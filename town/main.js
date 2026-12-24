import { Cap } from './rus/cap.js';
import './rus/signs.js'; // paints every sign in Russian; has to come first
// Shop Floor 3D - boot + main loop. Builds the world (prototype B2 look), the player, NPC bodies, the clock, the HUD, and
// loads the wave-2 modules listed in modules.json. The public API is the G object (see ../CONTRACTS.md).
import * as THREE from 'three';
import { makeMaterials, makePost, makeSky, makeEnvironment, makeDust, floorCanvases, canvasTex, SUNU } from './core/look.js';
import { buildShop, paintFloor, X0, X1, Z0, Z1, EAVE, DOORS } from './core/shop.js';
import { drawAtlas } from './core/atlas.js';
import { applyLightmaps, captureProbe, loadArm, LMU } from './core/realism.js';
import { Bus } from './core/bus.js';
import { Clock, Calendar } from './core/clock.js';
import { World, Doors } from './core/world.js';
import { Npcs } from './core/npcs.js';
import { Interact, Items, Inventory } from './core/interact.js';
import { Player } from './core/player.js';
import { Hud, Ui, Settings } from './core/ui.js';

const Q = new URLSearchParams(location.search);
// every sound output there is, so all of them can be silenced while the player is inside the house (web/house)
{ const AC = window.AudioContext; window.gameSounds = new Set();
  // one volume for everything: each output goes through a gain of its own, and the spoken lines read the same number
  const V = window.gameVolume = { v: Math.min(1, Math.max(0, parseFloat(localStorage['town.volume'] ?? '1'))) || 0, on: new Set(), get gain() { return this.v * this.v; }, set(v) { this.v = Math.min(1, Math.max(0, v)); localStorage['town.volume'] = String(this.v); for (const c of window.gameSounds) if (c._out) c._out.gain.value = this.gain; for (const f of this.on) f(this.gain); } };
  if (AC) window.AudioContext = class extends AC { constructor(...a) { super(...a); window.gameSounds.add(this); } get destination() { if (!this._out) { this._out = super.createGain(); this._out.gain.value = V.gain; this._out.connect(super.destination); } return this._out; } }; }
const loading = (t) => { const l = document.getElementById('loading'); if (l) l.querySelector('span').textContent = t; };
const KEY = window.FILM ? 'film.save' : 'town.save'; // the lesson videos (film.html) never touch the game's save
async function api(route, body) {
  if (route === '/api/seed') return (await fetch('rus/seed.json')).json();
  if (route === '/api/modules') return { web: ['town', 'rus', 'vehicles'] };
  if (route === '/api/save') { if (body) localStorage[KEY] = JSON.stringify(body); return JSON.parse(localStorage[KEY] || 'null'); }
  if (route === '/api/save/new') return { version: 1, meta: { saveId: 'rus', seat: 'me' }, settings: body.settings };
  throw new Error('no route ' + route);
}

// ---------------- renderer, scene, camera ----------------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
const cap = new Cap(() => fit()); const wide = () => Math.round(innerWidth * cap.scale); const high = () => Math.round(innerHeight * cap.scale);
const fit = () => { if (G.away) return; renderer.setSize(wide(), high(), false); post?.setSize(wide(), high()); };
renderer.setPixelRatio(1); renderer.domElement.style.cssText = 'display:block;width:100vw;height:100vh'; renderer.setSize(wide(), high(), false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
document.getElementById('view').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.03, 400); scene.add(camera);

const G = window.G = { THREE, scene, camera, renderer, api, modules: {}, started: false };
G.bus = new Bus();
loading('Loading company data');
G.seed = await api('/api/seed');
G.calendar = new Calendar(G.seed); G.clock = new Clock(G.bus, G.calendar);
G.settings = new Settings(G);

// ---------------- sun (dynamic, driven by the clock) ----------------
const sun = new THREE.DirectionalLight(0xffffff, 7.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2;
scene.add(sun, sun.target);
const SHADOW_C = new THREE.Vector3(-1, 2, 2); const R_SH = 24;
function fitSun(dir) {
  if (G.player) SHADOW_C.set(Math.round(G.player.position.x / 2) * 2, 2, Math.round(G.player.position.z / 2) * 2); const c = SHADOW_C;
  sun.position.copy(SHADOW_C).addScaledVector(dir, 70); sun.target.position.copy(SHADOW_C);
  const view = new THREE.Matrix4().lookAt(sun.position, SHADOW_C, new THREE.Vector3(0, 1, 0)).setPosition(sun.position).invert();
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity); const hi = lo.clone().negate(); const p = new THREE.Vector3();
  for (const x of [c.x - R_SH, c.x + R_SH]) for (const y of [-1.3, 7]) for (const z of [c.z - R_SH, c.z + R_SH]) { p.set(x, y, z).applyMatrix4(view); lo.min(p); hi.max(p); }
  const sc = sun.shadow.camera; sc.left = lo.x; sc.right = hi.x; sc.bottom = lo.y; sc.top = hi.y; sc.near = -hi.z - 5; sc.far = -lo.z + 5; sc.updateProjectionMatrix();
}

// ---------------- materials, the shop, the floor ----------------
loading('Building the shop');
const M = makeMaterials();
const atlasTex = canvasTex(drawAtlas()); atlasTex.wrapS = atlasTex.wrapT = THREE.ClampToEdgeWrapping;
const A = { lit: new THREE.MeshStandardMaterial({ map: atlasTex, vertexColors: true, roughness: 0.62 }), glow: new THREE.MeshStandardMaterial({ map: atlasTex, emissiveMap: atlasTex, emissive: 0xffffff, emissiveIntensity: 1.35, vertexColors: true, roughness: 0.3 }) };
A.lit.name = 'atlas'; A.glow.name = 'atlasGlow';
const shop = buildShop(scene, M, A);
const fc = floorCanvases(); paintFloor(fc, shop.footprints);
M.floor.userData.uPaint.value = canvasTex(fc.paint, true); M.floor.userData.uGrime.value = canvasTex(fc.grime, false);
for (const k of ['uPaint', 'uGrime']) { const tx = M.floor.userData[k].value; tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; tx.flipY = false; tx.needsUpdate = true; }
const floor = new THREE.Mesh(shop.B.floorGeo, M.floor); floor.receiveShadow = true; scene.add(floor);
makeSky(scene); makeEnvironment(renderer, scene);
loading('Loading lightmaps');
let LM = null; const USE_LM = !Q.has('nolm');
if (USE_LM) { try { LM = await applyLightmaps(shop, floor, M); } catch (e) { console.warn('no lightmaps yet (run tools/bake_all.sh):', e.message); } }
const fallback = [];
if (!LM) { // unbaked preview lighting
  const hemi = new THREE.HemisphereLight(0x8fa3c6, 0x52402f, 0.9); scene.add(hemi); fallback.push(hemi);
  for (const x of [-9, -3, 3, 9]) for (const z of [-0.5, 5.5]) { const s = new THREE.SpotLight(0xffe1b8, 14, 0, 1.0, 1.0, 2); s.position.set(x, 5.4, z); s.target.position.set(x, 0, z); scene.add(s, s.target); fallback.push(s); }
  for (const [x, z] of [[-9.5, -6.5], [-4, -6.5], [2.4, -6.5], [7, -6.5], [11, -6.5]]) { const l = new THREE.PointLight(0xdde8ff, 4, 8, 2); l.position.set(x, 2.6, z); scene.add(l); fallback.push(l); }
}
// exterior surfaces get reflections/ambient from the sky, not from the shop probe
const farMats = Object.entries(M).filter(([k]) => k.endsWith('Far')).map(([, m]) => m);
const skyScene = new THREE.Scene(); const skyMesh = makeSky(skyScene); const pmrem = new THREE.PMREMGenerator(renderer); let skyEnv = null;
function refreshSkyEnv() { const rt = pmrem.fromScene(skyScene, 0, 0.1, 400); if (skyEnv) skyEnv.dispose(); skyEnv = rt; for (const m of farMats) { m.envMap = rt.texture; m.envMapIntensity = 1.0; m.needsUpdate = true; } }

// ---------------- core systems ----------------
G.world = new World(G, shop);
G.interact = new Interact(G); G.items = new Items(G); G.inventory = new Inventory(G);
G.npcs = new Npcs(G); G.npcs.meta = await (await fetch('models/people/people.json')).json();
G.hud = new Hud(G); G.ui = new Ui(G);
G.doors = new Doors(G, M); G.world.doors = G.doors.list;
loading('Loading the first-person hand');
G.player = new Player(G, await loadArm());
G.seatPerson = () => G.seed.org_chart.people.find((p) => p.id === G.player.seat) || { name: G.player.seat, title: '' };
const dust = makeDust(scene, sun, { x0: X0, x1: X1, z0: Z0, z1: Z1 });
const inside = `(step(${X0.toFixed(1)}, p.x) * step(p.x, ${X1.toFixed(1)}) * step(${Z0.toFixed(1)}, p.z) * step(p.z, ${Z1.toFixed(1)}) * step(p.y, ${EAVE.toFixed(1)}))`;
let post = makePost(renderer, scene, camera, sun, inside, Q);

// ---------------- save ----------------
G.save = {
  data: null, dirty: false, _t: null,
  section(name) { this.data ||= { version: 1 }; return (this.data[name] ||= {}); },
  collect() { const s = this.data || { version: 1 }; s.version = 1; s.settings = G.settings.toJSON(); s.player = G.player.toJSON(); s.clock = G.clock.toJSON(); s.npcs = G.npcs.toJSON(); s.inventory = G.inventory.toJSON();
    for (const m of Object.values(G.modules)) if (m.saveSection && typeof m.serialize === 'function') { try { s[m.saveSection] = m.serialize(G); } catch (e) { console.error(e); } }
    G.bus.emit('save:collect', { save: s }); this.data = s; return s; },
  async write(now = false) { if (!G.started) return; const s = this.collect(); clearTimeout(this._t); const go = () => api('/api/save', s, 'PUT').catch((e) => console.warn('save failed', e.message));
    if (now) return go(); this._t = setTimeout(go, 400); },
};
addEventListener('beforeunload', () => { if (G.started && !window.FILM) localStorage[KEY] = JSON.stringify(G.save.collect()); });

// ---------------- items ----------------
const run = (name) => (ctx) => G.items.run(name, ctx); void run; G.items.handler('phone.open', () => {}); G.items.handler('fists', () => {});

// ---------------- people ----------------
loading('Bringing in the crew');
async function spawnCrew() {}

// ---------------- modules (wave 2) ----------------
async function loadModules() {
  let list = []; try { list = (await api('/api/modules')).web; } catch (e) { console.warn(e); }
  // Settings > "Shop only (QMS focus)": the game as it was before the outside wave - no town, cars or places (reload to switch)
  const OUTSIDE = []; if (false) { list = list.filter((n) => !OUTSIDE.includes(n)); console.info('[modules] shop only: skipping', OUTSIDE.join(', ')); }
  for (const name of list) {
    try { const mod = (await import(`./${name}/index.js`)).default; if (!mod) continue; await mod.init?.(G); G.modules[name] = mod; console.info(`[modules] ${name} ready`); }
    catch (e) { console.error(`[modules] ${name} failed`, e); G.hud.toast(`Module ${name} failed to load: ${e.message}`, 'bad', 8); }
  }
}

// ---------------- lighting state (clock -> sun, lamps, lightmap layers, sky, probe) ----------------
let lastProbe = { lamp: -1, day: -1, t: -1e9 }; let lastSkyDay = -1;
function updateLighting(force = false) {
  const s = G.clock.sun; const el = s.elevation; const k = THREE.MathUtils.smoothstep(el, -1, 6);
  sun.intensity = k * (7.5 + 2.5 * THREE.MathUtils.smoothstep(el, 10, 25));
  const warm = 1 - THREE.MathUtils.smoothstep(el, 4, 28); sun.color.setRGB(1.0, 0.66 + 0.26 * (1 - warm), 0.38 + 0.42 * (1 - warm));
  sun.castShadow = k > 0.01; SUNU.uSunDir.value.copy(s.dir); SUNU.uSunCol.value.copy(sun.color).multiplyScalar(k * (0.6 + 0.4 * warm)); SUNU.uDay.value = s.day;
  if (k > 0.01) fitSun(s.dir);
  const lamp = G.clock.lampLevel(); LMU.uLmLamp.value = lamp; LMU.uLmDay.value = s.day; M.lamp.emissiveIntensity = lamp > 0.5 ? 1 : 0.02;
  if (fallback.length) for (const l of fallback) l.intensity = l.isHemisphereLight ? 0.25 + 0.65 * Math.max(lamp, s.day) : (l.userData.i0 ??= l.intensity) * lamp;
  post.shafts.enabled = k > 0.01 && G.settings.get('quality') !== 'low';
  renderer.toneMappingExposure = 1.1 + 0.5 * (1 - Math.max(lamp, s.day)); // eyes adapt a little at night
  if (force || Math.abs(s.day - lastSkyDay) > 0.04) { lastSkyDay = s.day; refreshSkyEnv(); }
  if (G.started && (force || Math.abs(lamp - lastProbe.lamp) > 0.1 || Math.abs(s.day - lastProbe.day) > 0.12)) {
    lastProbe = { lamp, day: s.day }; const hide = [G.player.hand, ...G.npcs.list().map((n) => n.root), ...G.doors.list.filter((d) => d.mesh).map((d) => d.mesh)];
    if (LM) captureProbe(renderer, scene, hide);
  }
}
G.bus.on('clock:set', () => updateLighting(true));

// ---------------- quality ----------------
function applyQuality(q) {
  const msaa = q === 'high' ? 4 : q === 'med' ? 2 : 0; const P = new URLSearchParams(Q); P.set('msaa', String(msaa));
  post = makePost(renderer, scene, camera, sun, inside, P); post.bloom.enabled = q !== 'low'; post.setSize(wide(), high());
  sun.shadow.mapSize.set(q === 'low' ? 1024 : 2048, q === 'low' ? 1024 : 2048); sun.shadow.map?.dispose(); sun.shadow.map = null;
  updateLighting();
}
G.bus.on('settings:changed', ({ key, value }) => { if (key === 'quality') applyQuality(value); if (key === 'clockSpeed') G.clock.setSpeed(+value); });
// switching "Shop only" reloads straight back into this save, with or without the outside modules
G.bus.on('settings:changed', ({ key }) => { if (key !== 'shopOnly' || !G.started || G._reloading) return; G._reloading = true;
  G.hud.toast('Reloading...', 'info', 3); Promise.resolve(G.save.write(true)).finally(() => setTimeout(() => { location.href = location.pathname + '?autostart=continue'; }, 400)); });

// ---------------- start / load ----------------
G.start = async (opt) => {
  let save = null;
  if (opt.continue) save = await api('/api/save');
  if (!save) save = await api('/api/save/new', { campaign: opt.campaign || 'campaign', seat: opt.seat || 'P01', settings: G.settings.toJSON() });
  G.save.data = save; const seat = save.meta?.seat || 'P01'; G.player.seat = seat;
  document.getElementById('menu').hidden = true; loading('Bringing in the crew'); document.getElementById('loading').hidden = false;
  await spawnCrew(seat);
  G.settings.load(save.settings);
  if (save.clock) { G.clock.set(save.clock.t); } else G.clock.set(360);
  G.clock.setSpeed(+G.settings.get('clockSpeed') || 1);
  G.inventory.load({ slots: [], selected: 0 });
  if (save.player) { G.player.teleport(save.player.x, save.player.z, save.player.yaw); G.player.pitch = save.player.pitch || 0; G.player.health = save.player.health ?? 100; G.player.setMode(save.player.mode || 'work'); }
  else G.player.teleport(0.5, -10.6, Math.PI);
  if (save.npcs) for (const [id, h] of Object.entries(save.npcs)) { const n = G.npcs.get(id); if (n && h) { n.health = h.health ?? 100; if (h.alive === false) n.damage(0.0001 + n.health); } }
  G.hud.health(G.player.health / 100); G.hud.mode(G.player.mode); G.player.showHeld();
  G.bus.on('inventory:select', () => G.player.showHeld());
  await loadModules();
  G.started = true; G.npcs.settle(); updateLighting(true);
  document.getElementById('loading').hidden = true; document.getElementById('clickToPlay').hidden = false;
  G.bus.emit('save:loaded', { save }); G.bus.emit('game:ready', { seat, campaign: save.meta?.campaign });
  setInterval(() => G.save.write(), 60000);
};
G.bus.on('clock:set', () => { if (G.started) G.npcs.settle(); });

// ---------------- stats (F3) ----------------
const stats = (() => { const gl = renderer.getContext(); const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const S = { fps: 0, ms: 0, draws: 0, tris: 0, gpu: null, frames: 0, t0: performance.now(), pend: [], q: null, hist: [], cpu: 0, cpuH: [] };
  S.begin = () => { renderer.info.reset(); if (ext && !S.q && S.pend.length < 6) { S.q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, S.q); } };
  S.end = () => { S.draws = renderer.info.render.calls; S.tris = renderer.info.render.triangles;
    if (S.q) { gl.endQuery(ext.TIME_ELAPSED_EXT); S.pend.push(S.q); S.q = null; }
    while (S.pend.length && gl.getQueryParameter(S.pend[0], gl.QUERY_RESULT_AVAILABLE)) { const q = S.pend.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; S.hist.push(ms); cap.drew(ms); } if (S.hist.length > 60) S.hist.shift(); } gl.deleteQuery(q); }
    S.frames++; const now = performance.now(); if (now - S.t0 > 500) { S.fps = (S.frames * 1000) / (now - S.t0); S.ms = 1000 / Math.max(1, S.fps); S.frames = 0; S.t0 = now; S.gpu = S.hist.length ? S.hist.reduce((a, b) => a + b) / S.hist.length : null;
      const p = G.player.position; G.hud.stats(`fps    ${S.fps.toFixed(0).padStart(5)}   ${S.ms.toFixed(1)} ms\ncpu    ${S.cpu.toFixed(2).padStart(5)} ms\ngpu    ${S.gpu == null ? (ext ? '  ...' : '  n/a') : S.gpu.toFixed(2).padStart(5) + ' ms'}\ndraws  ${String(S.draws).padStart(5)}\ntris   ${(S.tris / 1000).toFixed(0).padStart(4)}k\nres    ${renderer.domElement.width}x${renderer.domElement.height}\npos    ${p.x.toFixed(1)}, ${p.z.toFixed(1)}  ${G.player.zone || ''}\nsun    ${G.clock.sun.elevation.toFixed(1)} deg  lamps ${LMU.uLmLamp.value}`); } };
  return S; })();

// Give the graphics memory back while another game has the screen (web/house). Pictures and shapes stay in ordinary memory
// and go up again on the next frame; what was painted on the card itself (skies, reflections) is left alone.
function freeGraphics(roots) {
  const seen = new Set(); const tex = (t) => { if (t?.isTexture && !t.isRenderTargetTexture && !seen.has(t)) { seen.add(t); t.dispose(); } };
  for (const root of roots) root.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } for (const m of [].concat(o.material || [])) { if (seen.has(m)) continue; seen.add(m); for (const k in m) tex(m[k]); for (const k in m.uniforms || {}) tex(m.uniforms[k]?.value); } });
  return seen.size;
}
G.rest = (on) => {
  if (on) { freeGraphics([scene]); sun.shadow.map?.dispose(); sun.shadow.map = null; renderer.setSize(16, 16, false); post.setSize(16, 16); renderer.getContext().flush(); return; }
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fit(); updateLighting(true);
};
addEventListener('resize', () => { if (G.away) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fit(); });

// ---------------- loop ----------------
const clock = new THREE.Clock(); let t = 0; const tmpO = new THREE.Vector3();
let lastHover = null; let hudAcc = 0;
// At most 60 pictures a second (a 240 Hz screen asks for 240 and starved the rest of the computer), fewer when the mouse is free or another window is in use.
let drawnAt = 0;
function frame(now = performance.now()) {
  requestAnimationFrame(frame);
  if (now - drawnAt < 1000 / Math.min(cap.fps, !G.started ? 12 : G.player.locked ? 60 : document.hasFocus() || window.FILM ? 30 : 10) - 2) return; drawnAt = now; frame.count = (frame.count || 0) + 1; window.__frames = frame.count;
  if (G.away) { clock.getDelta(); return; } // inside the house (web/house): the shop and the town stand still
  try { step(); } catch (e) { if (!frame.err) console.error('frame error', e); frame.err = (frame.err || 0) + 1; }
}
function step() {
  const dt = Math.min(clock.getDelta(), 0.05); t += dt; const c0 = performance.now();
  if (G.started) {
    G.clock.tick(dt); updateLighting();
    G.player.update(dt); G.npcs.update(dt); G.doors.update(dt);
    // crosshair target
    camera.updateMatrixWorld(); camera.getWorldPosition(tmpO); const pick = G.player.locked ? G.interact.pick(tmpO, G.player.lookDir()) : null; G.interact.current = pick;
    const id = pick?.entry.id || null; if (id !== lastHover) { lastHover = id; G.bus.emit('interact:hover', pick ? { id, kind: pick.entry.kind, name: pick.entry.name } : { id: null }); }
    G.hud.prompt(pick); hudAcc += dt; if (hudAcc > 0.25) { hudAcc = 0; G.hud.clock(G.clock); }
    for (const m of Object.values(G.modules)) if (m.update) { try { m.update(dt, G); } catch (e) { console.error('[modules] update', e); m.update = null; } }
    G.bus.emit('game:tick', { dt, t: G.clock.t });
  } else { camera.position.set(-6 + Math.sin(t * 0.05) * 3, 2.2, 6.5); camera.lookAt(2, 1.2, -2); }
  dust(t); G.hud.updateBubbles(camera);
  stats.cpu = performance.now() - c0;
  stats.begin(); post.render(t); stats.end();
}
G.cap = cap; { let was = 0; if (globalThis.document?.visibilityState) setInterval(async () => { if (document.hidden) return; const n = frame.count || 0; const drawn = n - was; was = n; const c = await fetch('/api/none').then((x) => x.json()).catch(() => ({})); cap.second(c, drawn); }, 1000); }
updateLighting(true); applyQuality(G.settings.get('quality'));
requestAnimationFrame(frame);

// ---------------- test hooks (tools/check.py) ----------------
window.__test = {
  stats: () => { const h = [...stats.hist].sort((a, b) => a - b); return { fps: stats.fps, gpu: stats.gpu, gpuMin: h[0] ?? null, gpuP25: h[Math.floor(h.length / 4)] ?? null, gpuMed: h[Math.floor(h.length / 2)] ?? null, draws: stats.draws, tris: stats.tris, cpu: stats.cpu, res: [renderer.domElement.width, renderer.domElement.height] }; },
  setCam(x, z, yaw, pitch = 0) { G.player.teleport(x, z, yaw); G.player.pitch = pitch; },
  look(yaw, pitch) { G.player.yaw = yaw; G.player.pitch = pitch; },
  lock() { G.player.locked = true; document.getElementById('clickToPlay').hidden = true; G.ui._noPause = true; },
  key(code, ms = 120) { dispatchEvent(new KeyboardEvent('keydown', { code })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code })), ms); },
  hold(code, ms) { G.player.keys[code] = true; return new Promise((r) => setTimeout(() => { G.player.keys[code] = false; r(G.player.position.toArray()); }, ms)); },
  click(button = 'lmb') { G.player.click(button); },
  setTime(hhmm, date) { G.clock.set(G.clock.at(date || G.clock.date(), hhmm)); },
  async walkTo(x, z) { const path = G.world.path(G.player.position, { x, z }); if (!path) return false; for (const p of path) { G.player.teleport(p.x, p.z); await new Promise((r) => setTimeout(r, 16)); } return true; },
  npcs: () => G.npcs.list().map((n) => ({ id: n.id, x: +n.position.x.toFixed(2), z: +n.position.z.toFixed(2), zone: n.zone, state: n.state, visible: n.visible, activity: n.activity, anim: n.animName })),
  lightmaps: () => LM && { meshes: LM.meshes, mismatched: LM.mismatched },
};
loading('Ready'); document.getElementById('loading').hidden = true;
G.begin = () => (G.beginning ||= G.start({ continue: !!localStorage[KEY] })); if (!Q.has('wait') && !window.FILM) G.begin();
window.__ready = true;
