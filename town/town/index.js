// Slot adapter: game/web/town/ (CONTRACTS.md section 0). Builds the town outside Fennimore's property on init and runs
// it every frame. Public API: G.town (see modules/town/INTEGRATION.md). Shared data: ./data/roads.json.
import { Town } from './src/town.js';
import * as L from './src/layout.js';

let town = null;
export default {
  id: 'town',
  async init(G) {
    const t0 = performance.now();
    const roads = await fetch(new URL('./data/roads.json', import.meta.url)).then((r) => r.json());
    town = new Town(G).build();
    G.town = {
      roads, layout: L,
      get weather() { const w = town.weather; return { kind: w.kind, snow: +w.snow.toFixed(3), cloud: +w.cloud.toFixed(3), tempF: w.tempF, plan: w.plan }; },
      // kind = 'snow' | 'overcast' | 'clear' | null (back to the daily plan); snow 0..1
      setWeather(kind, snow) { town.weather.override = kind ? { kind, snow: snow ?? (kind === 'snow' ? 0.8 : 0), cloud: kind === 'clear' ? 0.15 : kind === 'overcast' ? 0.85 : 0.97 } : null; town.minute(true); },
      signal: (node = 'T_HWY') => town.signalState(node),
      crossing: (id) => town.rail.crossing(id),
      crossings: () => Object.keys(town.rail.cross).map((id) => ({ id, ...town.rail.crossing(id) })),
      train: () => (town.rail.train ? { dir: town.rail.train.dir, head: town.rail.train.head, length: town.rail.train.length, speed: town.rail.train.speed } : null),
      spawnTrain: (dir = 1, cars = 40) => town.rail.spawn(dir, cars),
      doors: { list: () => town.doors.map((d) => ({ id: d.id, open: d.open, locked: !!d.locked, x: d.x, z: d.z, yaw: d.yaw, w: d.w })), set: (id, open) => town.setDoor(id, open, 'module'),
        // lock(id, on = true, { prompt, message }) closes + locks a business door (the player's E just shows `message`); forced = pried open
        lock: (id, on = true, o = {}) => town.lockDoor(id, on, o), unlock: (id, o = {}) => town.lockDoor(id, false, o), isLocked: (id) => !!town.doors.find((d) => d.id === id)?.locked },
      lightsOn: () => town.M.pool.uniforms.uOn.value > 0.5,
      lights: () => town.out.lights,
      sidewalkPath: (from, to) => sidewalkPath(roads, from, to),
      group: town.group, _town: town,
    };
    // the module API other modules look for (G.modules.town.api): functions, unlike the G.town getters
    this.api = { roads: () => G.town.roads, weather: () => G.town.weather,
      // per-approach signal colour for road users: 'green' | 'yellow' | 'red' | 'flashred' (treat as a stop sign); null = no signal there
      signalState: (node, from) => approachSignal(G.town.roads, town.signalState(node), node, from),
      railActive: () => Object.values(town.rail.cross).some((c) => c.active || c.gate > 0.05) };
    G.bus.on('events:weather', () => { const p = town.weather.plan; if (p) { p.kind = 'snow'; p.start = 0; p.dur = 9; p.peak = 0.9; } town.minute(true); });
    window.__test ||= {}; window.__test.town = { G, town, setWeather: G.town.setWeather, train: G.town.spawnTrain };
    console.info(`[town] built in ${(performance.now() - t0).toFixed(0)} ms: ${town.group.children.length} objects, ${town.out.colliders.length} colliders`);
  },
  update(dt) { town?.update(dt); },
};

// the lamp state of the signal at `node` as seen from the approach coming from node `from` (roads.json signals[].ns / .ew)
function approachSignal(roads, st, node, from) {
  if (!st) return null; const S = roads.signals?.find((s) => s.node === node); if (!S) return null;
  const e = roads.edges.find((q) => (q.a === node && q.b === from) || (q.b === node && q.a === from)); const grp = e && S.ew?.includes(e.id) ? 'ew' : 'ns';
  const c = st[grp]; if (st.flash) return c === 'red' ? 'flashred' : 'green'; return c;
}

// shortest path on the sidewalk graph (Dijkstra; ~150 nodes): from/to = {x, z}; returns [{x, z}...] or null
function sidewalkPath(roads, from, to) {
  const N = roads.sidewalks.nodes; const E = roads.sidewalks.edges; const adj = new Map(N.map((n) => [n.id, []]));
  for (const e of E) { adj.get(e.a).push([e.b, e.len]); adj.get(e.b).push([e.a, e.len]); }
  const near = (p) => N.reduce((b, n) => (Math.hypot(n.x - p.x, n.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? n : b), N[0]);
  const s = near(from).id; const t = near(to).id; const dist = new Map([[s, 0]]); const prev = new Map(); const open = new Set([s]);
  while (open.size) { let u = null; for (const k of open) if (u === null || dist.get(k) < dist.get(u)) u = k; open.delete(u); if (u === t) break;
    for (const [v, w] of adj.get(u)) { const d = dist.get(u) + w; if (d < (dist.get(v) ?? Infinity)) { dist.set(v, d); prev.set(v, u); open.add(v); } } }
  if (!dist.has(t)) return null; const out = []; for (let k = t; k; k = prev.get(k)) { const n = N.find((q) => q.id === k); out.unshift({ x: n.x, z: n.z }); } return out;
}
