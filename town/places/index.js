// modules/places - enterable businesses outside the shop + money. Slot adapter for game/web/places/ (see INTEGRATION.md).
// Diner (Darla + Vern, co-workers' lunch), gas station / convenience store (Brianna, fuel, lottery, Detroit robbery),
// bar (Andre, Merle, Tina; darts + pool; drinking), hardware store (Walt; inventory items with real uses), bank (Grace;
// teller + 24h ATM), the wallet (cash, company card, checking, weekly owner's draw), the phone Wallet + Map apps with
// a "Go here" floor trail, crime (shoplifting, robbery, break-in) with witnesses and a police response.
// Public API: G.places (see the bottom of init) and G.modules.places.api (same object).
import { loadTown, makePlaces } from './src/places.js';
import { makeMoney } from './src/money.js';
import { makeStaff } from './src/staff.js';
import { makeActivities } from './src/activities.js';
import { makeItems } from './src/items.js';
import { makeEffects } from './src/effects.js';
import { makeGames } from './src/games.js';
import { makeCrime } from './src/crime.js';
import { makeLunch } from './src/lunch.js';
import { makeMap } from './src/mapapp.js';

const CSS = `
.pl-panel .body{font:14px/1.4 system-ui,sans-serif}
.pl-menu-head{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 10px}.pl-menu-head b{font-size:16px}
.pl-menu table,.pl-tx{width:100%;border-collapse:collapse}.pl-menu td{padding:3px 4px;font-size:13px;border-bottom:1px solid #ffffff14;vertical-align:middle}
.pl-menu td.pr{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;color:#f3d27a}.pl-menu td.q{white-space:nowrap;text-align:right;width:96px}
.pl-menu td.q span{display:inline-block;width:22px;text-align:center;font-weight:700}
.pl-panel button{font:inherit;padding:5px 11px;border-radius:6px;border:1px solid #ffffff30;background:#2b3038;color:#eee;cursor:pointer}.pl-panel button:hover{background:#3a414c}
.pl-panel button:disabled{opacity:.35;cursor:default}.pl-panel button.ghost{background:transparent;color:#ff9b8a;border-color:#ff9b8a55}
.pl-total{margin:8px 0 6px;font-size:15px}.pl-total b{color:#f3d27a;font-size:18px}
.pl-pay{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.pl-pay button{background:#2f5d3a;border-color:#5fa86f}.pl-pay button:hover{background:#3c7449}
.pl-cards{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 12px}.pl-card{border-radius:10px;padding:10px 12px;background:#2a2f36}.pl-card small{display:block;opacity:.7;font-size:11px}
.pl-card b{font-size:20px;font-variant-numeric:tabular-nums}.pl-card em{display:block;font-size:11px;opacity:.6;font-style:normal}
.pl-card.cash{background:linear-gradient(135deg,#2f4a33,#22352a)}.pl-card.co{background:linear-gradient(135deg,#1f3550,#172638)}.pl-card.ck{background:linear-gradient(135deg,#3a3326,#2a251c)}
.pl-wallet .pl-card.ck{grid-column:span 2}.pl-tx td{padding:4px 3px;border-bottom:1px solid #ffffff10;font-size:12px}
.pl-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0}.pl-row b{width:80px}.pl-row input{width:90px;padding:5px;border-radius:6px;border:1px solid #ffffff30;background:#15181c;color:#eee}
.pl-msg{min-height:20px;color:#9be3a4}.pl-panel .dim,.pl-map .dim,.pl-wallet .dim{opacity:.62;font-size:12px}
.pl-map{font:13px system-ui,sans-serif}.pl-map canvas{border-radius:10px;display:block;margin:0 auto 6px;box-shadow:0 2px 10px #0006}
.pl-map-key{display:flex;gap:12px;justify-content:center;font-size:11px;opacity:.8;margin-bottom:6px}.pl-map-key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:middle}
.pl-map-route{background:#3a3210;border:1px solid #ffd60a55;border-radius:8px;padding:6px 8px;margin:4px 0;display:flex;justify-content:space-between;align-items:center}
.pl-map-list{max-height:260px;overflow:auto}.pl-map-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 2px;border-bottom:1px solid #ffffff12}
.pl-map-row button,.pl-map-route button{font:inherit;padding:4px 9px;border-radius:6px;border:1px solid #ffd60a66;background:#2b2a1c;color:#ffd60a;cursor:pointer;white-space:nowrap}
.pl-map .ok{color:#7fd88f;font-weight:600}.pl-map .no{color:#ff9b8a}
.pl-pool canvas{width:100%;border-radius:8px;cursor:crosshair;display:block}.pl-pool-info{display:flex;justify-content:space-between;margin-top:6px}
.pl-ticket{background:linear-gradient(135deg,#7a5a10,#c8a032);border-radius:12px;padding:12px;color:#1a1408}.pl-ticket.gold7{background:linear-gradient(135deg,#8a1010,#e04040);color:#fff}
.pl-ticket>b{font-size:22px;letter-spacing:2px;display:block}.pl-ticket>span{font-size:12px}.pl-spots{margin-top:8px;background:#f6efd8;border-radius:8px}
.pl-spots i{position:absolute;width:120px;height:110px;display:flex;align-items:center;justify-content:center;font:800 26px system-ui;color:#7a1010;font-style:normal}
.pl-spots canvas{position:absolute;left:0;top:0;width:100%;height:100%;border-radius:8px;cursor:pointer}
.pl-say{position:fixed;left:50%;bottom:120px;transform:translateX(-50%);z-index:60}
.pl-fade{position:fixed;inset:0;background:#000;color:#ddd;display:flex;align-items:center;justify-content:center;text-align:center;z-index:9999;opacity:0;transition:opacity .8s;pointer-events:none;font:16px system-ui}
.pl-fade.on{opacity:1}.pl-fade b{font-size:22px;display:block;margin-bottom:8px}
`;

const mod = {
  id: 'places',
  saveSection: 'places',
  async init(G) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const data = await (await fetch(new URL('./data/places.json', import.meta.url))).json();
    const sec = G.save.section('places');
    const P = (this.P = { data, sec, saveId: () => G.save.data?.meta?.saveId || 'nosave' });
    const town = await loadTown(G, data); P.roads = town.roads;
    P.money = makeMoney(G, sec, data.wallet);
    P.places = makePlaces(G, P); P.current = () => P.places.current();
    const townBuilds = !!G.modules.town || G.world.zones.some((z) => town.places[z.id]);
    for (const def of Object.values(town.places)) { const p = P.places.add(def); if (!townBuilds) P.places.placeholderShell(p); if (p.kind === 'gas') P.places.pumps(p); }
    P.places.wrapWorld(); G.bus.on('game:ready', () => P.places.wrapWorld());
    P.staff = makeStaff(G, P); P.activities = makeActivities(G, P); P.items = makeItems(G, P); P.effects = makeEffects(G, P);
    P.games = makeGames(G, P); P.crime = makeCrime(G, P); P.lunch = makeLunch(G, P); P.map = makeMap(G, P, town.roads);
    const A = P.activities;
    P.sit = (p, i) => A.sit(p, i); P.seatTaken = (p, i) => A.taken(p, i); P.fuel = { atPump: (p, pump) => A.atPump(p, pump) };
    P.staff.seatTaken = (pid, i) => pid === 'rusty_plow' && i === 2 && !!P.staff.get('S05')?.npc.visible;

    // ---------------- what an interactable does
    P.act = (p, b, ctx) => {
      const a = b.act || 'menu'; if (A.seat && !['menu', 'darts'].includes(a.split(':')[0])) A.stand();
      if (a === 'menu') return A.openMenu(p, { pre: b.pre });
      if (a === 'menu:sport') return A.openMenu(p, { sport: true, title: 'Sporting goods counter' });
      if (a.startsWith('buy:')) { const id = a.slice(4); return A.openMenu(p, { pre: id, filter: (m) => m.id === id }); }
      if (a.startsWith('shelf:')) return P.crime.shelf(p, b);
      if (a === 'lottery') return A.openMenu(p, { filter: (m) => m.kind === 'lottery', title: 'Scratch-offs' });
      if (a === 'darts') return P.games.dart(p);
      if (a === 'pool') return P.games.pool(p);
      if (a === 'jukebox') return A.jukebox();
      if (a === 'atm') return A.bank(p, true);
      if (a === 'bank') return A.bank(p, false);
      void ctx;
    };
    // ---------------- staff: E/LMB = their job, T = talk
    P.onStaffUse = (s) => { const p = P.places.byId.get(s.place); if (!p) return; const role = s.def.role;
      if (['waitress', 'cashier', 'bartender', 'clerk'].includes(role)) return A.openMenu(p); if (role === 'teller') return A.bank(p, false); P.staff.openSay(s); };
    P.onStaffAction = (s, a) => { const p = P.places.byId.get(s.place); if (!p) return;
      if (a.do === 'serve' && p.cfg.menu.some((m) => m.id === a.item)) setTimeout(() => A.openMenu(p, { pre: a.item }), 900);
      if (a.do === 'refuse') A.refusedUntil[p.id] = G.clock.t + 30;
      if (a.do === 'call911') P.crime.police(p, 40, a.why || 'staff call'); };
    P.situation = (s) => { const p = P.places.byId.get(s.place); const pp = G.player.position; const co = G.npcs.list().filter((n) => /^P(0[2-9]|1[01])$/.test(n.id) && n.visible && p && P.places.at(n.position.x, n.position.z) === p).map((n) => n.name);
      const d = P.effects.drunk(); const w = P.crime.wanted();
      return `${G.clock.weekday()} ${G.clock.time()}, ${G.clock.date()}. You are at work at ${p?.name || 'your place'}${p && !p.open ? ' (closing / closed)' : ''}. Gene is ${A.seat?.place === p?.id ? 'sitting ' + (p.L.seats[A.seat.i].stool ? 'at the counter' : 'in a booth') : Math.hypot(s.npc.position.x - pp.x, s.npc.position.z - pp.z) < 2.5 ? 'right in front of you' : 'nearby'}.${co.length ? ` His employees here: ${co.join(', ')}.` : ''}${d > 0.6 ? ' Gene is clearly drunk.' : d > 0.3 ? ' Gene has had a few.' : ''}${G.player.mode === 'human' && G.inventory.held()?.def?.id === 'glock19' ? ' Gene has a pistol in his hand.' : ''}${w && P.crime.recognised(s) ? ` You know Gene just committed ${w.kind} at ${w.placeName}.` : ''}`; };
    P.onEnter = (p) => { const sv = A.server(p); if (p.open && sv && !P.crime.wanted() && Math.random() < 0.8) setTimeout(() => sv.npc.alive && sv.npc.say({ diner: ['Mornin\', Gene! Sit anywhere, hon.', 'Hey there, Gene. Coffee?'], gas: ['Hey.', 'Hi! Cold enough for ya?'], bar: ['Gene! What\'ll it be?', 'Look what the cold dragged in.'], hardware: ['Afternoon, Gene. Holler if you need anything.'], bank: ['Good afternoon, Mr. Haverstock.'] }[p.kind][Math.floor(Math.random() * 2) % ({ hardware: 1, bank: 1 }[p.kind] || 2)], { seconds: 3 }), 700); P.crime.detroit(p); };
    P.onBuilt = (p) => spawnStaff(p);
    G.bus.on('places:exit', () => { if (A.seat) A.stand(); });

    // ---------------- staff bodies: spawned when their place is built, shown only while their place is near + staffed
    const PRESENT = { S05: ['15:00', '23:30'], S06: ['17:00', '01:00'] };
    async function spawnStaff(p) {
      for (const id of p.cfg.staff || []) { const sp = p.L.staff[id]; if (!sp) continue; let at;
        if (sp.seat != null) { const seat = p.L.seats[sp.seat]; at = { x: seat.x - 0.3, z: seat.z + 0.1, yaw: seat.yaw }; } else at = sp;
        const w = p.fr.toWorld(at.x, at.z); const s = await P.staff.spawn(id, { x: w.x, z: w.z, yaw: p.fr.yaw(at.yaw) }, { home: { x: w.x, z: w.z, yaw: p.fr.yaw(at.yaw), anim: sp.anim || 'idle' }, place: p.id });
        P.staff.placeAt(s.npc, { x: w.x, z: w.z, yaw: p.fr.yaw(at.yaw) }, sp.anim || 'idle'); }
    }
    const inSpan = (sp) => { const m = G.clock.minuteOfDay(); const a = +sp[0].slice(0, 2) * 60 + +sp[0].slice(3); let b = +sp[1].slice(0, 2) * 60 + +sp[1].slice(3); if (b <= a) b += 1440; return (m >= a && m < b) || (m + 1440 >= a && m + 1440 < b); };
    let visT = 0;
    this._vis = () => {
      const pp = G.player.position;
      for (const s of P.staff.list.values()) { if (/^S(09|10|11)$/.test(s.bodyId)) continue; const p = P.places.byId.get(s.place); if (!p) continue;
        const near = Math.hypot(pp.x - p.center.x, pp.z - p.center.z) < 40; const on = near && p.open && (!PRESENT[s.bodyId] || inSpan(PRESENT[s.bodyId])) && s.npc.alive !== false;
        if (on !== !!s.npc.visible) { P.staff.show(s, on); if (on && s.home && !s.walking) P.staff.placeAt(s.npc, s.home, s.home.anim); } }
      // closing time with Gene inside
      const p = P.current(); if (p && !p.open && !p._closedSaid) { p._closedSaid = true; const sv = [...P.staff.list.values()].find((s) => s.place === p.id && s.def.role !== 'regular'); G.hud.toast(`${p.name} is closed now.`, 'info', 3); void sv; }
      if (p?.open) p._closedSaid = false;
    };

    // ---------------- phone: Wallet + Map apps, P opens the phone's home screen (M stays ShopTrack)
    G.ui.phone.setApp('wallet', (el) => P.money.renderApp(el), 'Wallet');
    G.ui.phone.setApp('map', (el) => P.map.render(el), 'Map');
    addEventListener('keydown', (e) => { if (e.code !== 'KeyP' || e.repeat || !G.started || document.activeElement?.closest?.('input,textarea')) return; if (G.ui.isOpen('phone')) { G.ui.closePanel('phone'); return; } if (G.ui.anyOpen()) return; G.ui.phone.open(); });

    // ---------------- public API
    const api = (this.api = {
      P, places: () => P.places.list.map((p) => ({ id: p.id, name: p.name, kind: p.kind, open: p.open, built: p.built, hours: P.places.hoursText(p), rect: p.rect })),
      current: () => P.current()?.id || null, at: (x, z) => P.places.at(x, z)?.id || null,
      money: { cash: () => P.money.cash(), checking: () => P.money.checking(), company: () => P.money.company(), pay: (n, how, what, where) => P.money.pay(n, how, what, where), addCash: (n, what) => P.money.addCash(n, what), tx: () => P.money.W.tx },
      drunk: () => P.effects.drunk(), energy: () => P.effects.energy(), wanted: () => P.crime.wanted(),
      fuel: { get: (id = 'car-P01') => A.fuelLevel(id), add: (id, gal) => A.fuelAdd(id, gal), capacity: (id = 'car-P01') => A.fuelCapacity(id) },
      dui: (o) => P.crime.dui(o), robberySpot: (id) => P.crime.robberySpot(P.places.byId.get(id)),
      police: (id, why = 'trouble') => P.crime.police(P.places.byId.get(id) || null, 20, why),
      go: (id) => { const d = P.map.dests().find((x) => x.id === id); if (d) P.map.go(d); return !!d; }, openMap: () => G.ui.phone.open('map'), openWallet: () => G.ui.phone.open('wallet'),
    });
    G.places = api;
    console.info('[places] ready:', P.places.list.map((p) => p.id).join(', '), townBuilds ? '(inside the town shells)' : '(placeholder shells - no town module)');
  },
  update(dt, G) {
    const P = this.P; if (!P) return;
    P.places.update(dt); P.staff.update(dt); P.activities.update(); P.effects.update(dt); P.crime.update(dt); P.crime.tick(dt); P.map.update(dt);
    const now = performance.now(); if (!(now - (this._t || 0) < 500)) { this._t = now; this._vis(); }
    void G;
  },
  serialize() { return this.P?.sec || {}; },
};
export default mod;
