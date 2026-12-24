// The town: builds everything outside Fennimore's property and runs it (lights, weather, trains, signal, doors).
// Public API on G.town (see INTEGRATION.md).
import * as THREE from 'three';
import { Builder } from '../../core/build.js';
import { scan, SUNU } from '../../core/look.js';
const SUNU_COL_SCALE = (k) => SUNU.uSunCol.value.multiplyScalar(k);
import * as L from './layout.js';
import * as TX from './textures.js';
import { paintMask, makeTerrain, makeRoads, makePond, sidewalkParts, TU } from './ground.js';
import { business, churchExtras, gasExtras, elevator, houseMatrix, houseSchedule, signQuad } from './buildings.js';
import { poles, streetLights, streetSigns, trafficSignal, smallProps, parkBits, snowbanks, makeClear, treeSpots, Trees, treelineRing, inst } from './props.js';
import { Rail } from './rail.js';
import { yard, G_signs } from '../../rus/yard.js';
import { houseTypes, overShops } from '../../rus/blocks.js';
import { WU, cloudDome, dayPlan, weatherAt, snowfall, chimneySmoke, SkyProbe, fogColour } from './weather.js';

const g = L.GROUND; const PI = Math.PI;
const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const openAt = (hours, min) => { if (!hours) return false; const a = hm(hours[0]); let b = hm(hours[1]); if (b <= a) b += 1440; const m = min < a ? min + 1440 : min; return m >= a && m < b; };

export class Town {
  constructor(G) { this.G = G; this.group = new THREE.Group(); this.group.name = 'town'; this.removers = []; this.out = { colliders: [], zones: [], doors: [], lit: [], canopyLights: [], lotPoleList: [], lights: [] };
    this.weather = { kind: 'overcast', snow: 0, cloud: 0.8, tempF: 22, plan: null, override: null }; this.t = 0; this.adapt = 1; this.lastMin = -1; this.signal = { phase: 0, t: 0 }; }

  materials(env) {
    const M = this.M = {}; const all = [];
    const std = (name, o = {}, wuv = 0) => { const { vc, ...rest } = o; const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: vc !== false, roughness: 0.8, metalness: 0, ...rest }); m.userData.wuv = wuv; m.name = 'town_' + name; M[name] = m; all.push(m); return m; };
    const S = (n) => { const s = scan(n); return { map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap }; };
    std('concrete', { ...S('cwall'), roughness: 1 }, 3); std('block', { ...S('block'), roughness: 1 }, 2.4); std('tin', { ...S('tin'), roughness: 1, metalness: 0.25 }, 2.0); std('shutter', { ...S('shutter'), roughness: 1, metalness: 0.4 }, 1.6);
    std('brick', { map: TX.brick(), roughness: 0.92 }, 1.2); std('siding', { map: TX.siding(), roughness: 0.7 }, 2.4); std('ruPanel', { map: TX.ruPanel(), roughness: 0.95 }, 2.8); std('sidingTint', { map: M.siding.map, roughness: 0.7 }, 2.4);
    std('panelWall', { map: TX.panel(), roughness: 0.5, metalness: 0.35 }, 7.2); std('roof', { map: TX.roofSnow(), roughness: 0.8 }, 3); std('roofMetal', { map: M.roof.map, roughness: 0.6 }, 4);
    std('trim', { roughness: 0.6 }); std('metal', { roughness: 0.45, metalness: 0.6 }); std('steelRail', { roughness: 0.45, metalness: 0.8 }); std('paint', { roughness: 0.55 }); std('shutterPaint', { roughness: 0.7 });
    std('wood', { roughness: 0.9 }); std('gravel', { map: TX.gravel(), roughness: 1 }, 2); std('snow', { roughness: 0.75, color: 0xd4dbe3 }); std('snowV', { roughness: 0.8 }); std('vcol', { roughness: 0.65 }); std('tree', { roughness: 0.95 });
    std('woodI', { vc: false, color: 0x5a4632, roughness: 0.9 }); std('metalI', { vc: false, roughness: 0.45, metalness: 0.5 }); std('tie', { vc: false, color: 0x4a3c30, roughness: 0.95 });
    std('impostor', { vc: false, map: TX.treeImpostors(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }); std('treeline', { vc: false, map: TX.treeline(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, color: 0xd8d8d8 });
    // glows
    std('lampGlow', { roughness: 0.5, emissive: 0xffd9a0, emissiveIntensity: 0 });
    M.signLitPlain = std('signLitPlain', { roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.3 }); M.signLitPlain.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;'); }; M.signLitPlain.customProgramCacheKey = () => 'tsignplain';
    this.atlas = this.makeAtlas(); const at = this.atlas.texture();
    std('signPaint', { map: at, roughness: 0.6 }); std('signLit', { map: at, emissiveMap: at, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.4 });
    // business windows: building index from position (aB) -> uLit[aB]
    this.uLit = { value: new Array(16).fill(0) };
    const wg = std('winGlow', { roughness: 0.08, emissive: 0xffc98e, emissiveIntensity: 1, envMapIntensity: 1.4 });
    wg.onBeforeCompile = (sh) => { sh.uniforms.uLit = this.uLit; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aB; varying float vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = aB;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit[16]; varying float vB;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uLit[int(vB + 0.5)];'); };
    wg.customProgramCacheKey = () => 'twinglow';
    const hw = std('houseWin', { roughness: 0.08, emissive: 0xffc184, emissiveIntensity: 1, envMapIntensity: 1.3 });
    hw.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat hw = fract(sin(floor(vColor.r * 2000.0 + 0.5) * 12.9898 + floor(vLit * 50.0 + 0.5) * 7.233) * 437.585); totalEmissiveRadiance *= vLit * step(0.45, hw) * (0.6 + hw * 0.6) * (hw > 0.975 ? vec3(0.9, 0.25, 1.6) : vec3(1.0));'); };
    hw.customProgramCacheKey = () => 'thousewin';
    std('rug', { map: TX.rug(), roughness: 1 }, 0); std('gold', { color: 0xffc23d, metalness: 1, roughness: 0.22 });
    // windows of the flats above the shops: same idea, switched together (uOver)
    this.uOver = { value: 0 }; const ow = std('overWin', { roughness: 0.08, emissive: 0xffc184, emissiveIntensity: 1, envMapIntensity: 1.3 });
    ow.onBeforeCompile = (sh) => { sh.uniforms.uOver = this.uOver; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uOver;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat hw = fract(sin(floor(vColor.r * 2000.0 + 0.5) * 12.9898) * 437.585); totalEmissiveRadiance *= uOver * step(0.45, hw) * (0.6 + hw * 0.6) * (hw > 0.975 ? vec3(0.9, 0.25, 1.6) : vec3(1.0));'); };
    ow.customProgramCacheKey = () => 'overwin';
    M.interior = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x333333 }); M.interior.name = 'town_interior'; M.interiorFloor = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x333333 }); M.interiorFloor.name = 'town_interiorFloor';
    M.wire = new THREE.LineBasicMaterial({ color: 0x1c1c1c });
    M.lens = new THREE.MeshBasicMaterial({ color: 0xffffff }); M.lensStreet = new THREE.MeshBasicMaterial({ color: 0x111111 });
    M.pool = new THREE.ShaderMaterial({ uniforms: { uOn: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; varying float vZ; void main() { vUv = uv; mat4 im = mat4(1.0);\n#ifdef USE_INSTANCING\nim = instanceMatrix;\n#endif\nvec4 mv = viewMatrix * modelMatrix * im * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uOn; varying vec2 vUv; varying float vZ; void main() { float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.0) * uOn * exp(-vZ * 0.006); gl_FragColor = vec4(vec3(1.0, 0.74, 0.46) * a * 0.55, 1.0); }' });
    for (const m of all) { m.envMap = env; m.needsUpdate = true; }
    this.envMats = all; return M;
  }
  makeAtlas() {
    const A = new TX.Atlas(2048, 3072);
    const S = { lakeview_diner: { bg: '#1a1a1c', fg: '#ff4a3d', glow: '#ff2a1a', font: 'Georgia, serif', weight: 700 }, pantry_plus: { bg: '#b8242a', fg: '#ffffff' }, lakeland_bank: { bg: '#1f3b2c', fg: '#e8d49a', font: 'Georgia, serif' },
      post_office: { bg: '#1d3557', fg: '#ffffff' }, weller_hardware: { bg: '#efe6d2', fg: '#a3201c', border: '#a3201c' }, rusty_plow: { bg: '#1b1512', fg: '#ffb347', glow: '#ff8a00', font: 'Georgia, serif' },
      community_church: { bg: '#3d2b22', fg: '#f4efe2' }, kessler_machine: { bg: '#f2f2ee', fg: '#1d3557', border: '#1d3557' }, bontrager_welding: { bg: '#e8b511', fg: '#1a1a1a', border: '#1a1a1a' }, grain_office: { bg: '#2e2a26', fg: '#efe9dc' } };
    for (const b of L.BUILDINGS) { const lines = b.kind === 'church' ? ['TAMWORTH', 'COMMUNITY CHURCH', 'SUNDAY WORSHIP 10:30', 'ALL ARE WELCOME'] : [b.sign]; A.sign('sign_' + b.id, b.kind === 'church' ? 512 : 1024, b.kind === 'church' ? 240 : 160, lines, { ...S[b.id], fill: b.kind === 'church' ? 0.86 : 0.7 }); }
    A.sign('sign_storage', 1024, 160, ['TAMWORTH STORAGE'], { bg: '#e9e6dc', fg: '#2a3a52', border: '#2a3a52' }); A.sign('sign_lease', 640, 160, ['FOR LEASE', '574-555-0148'], { bg: '#f4f4f0', fg: '#b3141c', border: '#b3141c', fill: 0.8 });
    A.sign('sign_elevator', 1024, 128, ['HARLAN VALLEY GRAIN CO-OP'], { bg: '#c8c1b4', fg: '#3a2e26', border: false });
    for (const n of ['Tamworth Rd', 'Elm St', 'Marlow Pike', 'SR 213', 'Church St', 'Mill St', 'Depot St']) A.sign('street_' + n, 512, 92, [n], { bg: '#1f5b34', fg: '#f4f7f2', border: '#f4f7f2', fill: 0.78 });
    G_signs(A); TX.drawStop(A); TX.drawCrossbuck(A);
    for (const v of [30, 35, 40]) A.sign('speed' + v, 160, 200, ['SPEED', 'LIMIT', String(v)], { bg: '#f4f4f0', fg: '#111', border: '#111', fill: 0.86 });
    A.sign('townlimit', 400, 220, ['PIERCETON', 'TOWN LIMIT'], { bg: '#1f5b34', fg: '#f4f7f2', border: '#f4f7f2', fill: 0.7 });
    A.sign('park', 500, 180, ['MILLPOND PARK', 'TOWN OF PIERCETON'], { bg: '#3d3a33', fg: '#efe6d2', fill: 0.72 });
    A.sign('price', 256, 256, ['PANTRY PLUS', 'REG  2.89', 'PLUS 3.19', 'DSL  3.59'], { bg: '#121212', fg: '#ff3b2f', glow: '#ff2010', border: '#d8dadb', fill: 0.86 });
    return A;
  }

  build() {
    const G = this.G; const grp = this.group; G.scene.add(grp);
    this.probe = new SkyProbe(G.renderer); this.probe.refresh(true); const env = this.probe.texture;
    const M = this.materials(env); this.probe.listeners.push((t) => { for (const m of this.envMats) m.envMap = t; });
    // ground
    const mk = paintMask(); this.mask = mk; grp.add(makeTerrain(mk.mask, mk.dirt, env)); const asph = scan('asphalt').map; grp.add(makeRoads(asph, env)); grp.add(makePond(env));
    for (const m of grp.children) if (m.material?.envMap !== undefined && !this.envMats.includes(m.material)) this.envMats.push(m.material);
    // static kit (merged per material)
    const kit = new Builder(M); sidewalkParts(kit);
    for (const b of L.BUILDINGS) { business(kit, b, this.atlas, this.out); if (b.kind === 'church') churchExtras(kit, b, this.atlas); if (b.kind === 'gas') gasExtras(kit, b, this.atlas, this.out); }
    elevator(kit, this.atlas, this.out); streetSigns(kit, this.atlas, this.out); parkBits(kit, this.atlas, this.out);
    { const p = this.out.pavilion; const [x0, z0, x1, z1] = p.rect; kit.box('roof', x1 - x0 + 0.6, 0.18, z1 - z0 + 0.6, (x0 + x1) / 2, p.y + 0.6, (z0 + z1) / 2, { col: 0xffffff }); kit.box('wood', x1 - x0, 0.5, z1 - z0, (x0 + x1) / 2, p.y + 0.25, (z0 + z1) / 2, { col: 0x6b4f37 }); }
    // the core's two plain neighbour buildings get snow on their roofs + colliders
    kit.box('snow', 16.6, 0.12, 30.6, -48, 7.27, -2, { col: 0xffffff }); kit.box('snow', 13.6, 0.12, 21.6, 46, 4.86, 12, { col: 0xffffff });
    this.out.colliders.push([-56, -17, -40, 13, 7], [39, 1, 53, 23, 4.8]);
    { // dress them: Tamworth Storage (tin, north face z = -17) and an empty block building for lease (west face x = 39)
      const A = this.atlas.slots; kit.box('shutter', 3.6, 3.4, 0.1, -50, g + 1.7, -17.06, { col: 0xb9bcbd }); kit.box('shutter', 3.6, 3.4, 0.1, -45, g + 1.7, -17.06, { col: 0xb9bcbd }); kit.box('trim', 1.0, 2.1, 0.08, -42, g + 1.05, -17.05, { col: 0x5d646a });
      signQuad(kit, 'signPaint', A.sign_storage, -48, g + 5.0, -17.12, PI, 7.0, 1.1);
      kit.box('trim', 0.08, 2.1, 1.0, 38.95, g + 1.05, 6, { col: 0x5d646a }); for (const z of [9, 13, 17]) { kit.box('trim', 0.06, 1.2, 1.6, 38.96, g + 1.7, z, { col: 0xe8e4dc }); kit.box('winGlow', 0.05, 1.0, 1.4, 38.93, g + 1.7, z, { col: 0x20262c }); }
      signQuad(kit, 'signPaint', A.sign_lease, 38.9, g + 3.4, 12, -PI / 2, 4.0, 1.0);
    }
    // bank time/temperature sign (its own little canvas, redrawn each game minute)
    this.ttCanvas = document.createElement('canvas'); this.ttCanvas.width = 256; this.ttCanvas.height = 96; this.ttTex = TX.tex(this.ttCanvas, true, false);
    M.ttSign = new THREE.MeshStandardMaterial({ map: this.ttTex, emissiveMap: this.ttTex, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.4 }); this.envMats.push(M.ttSign); M.ttSign.envMap = env;
    kit.box('metal', 0.1, 1.0, 0.1, 100.2, g + 3.6, -80.5, { col: 0x333 }); kit.box('paint', 0.12, 0.85, 2.0, 100.75, g + 3.4, -80.5, { col: 0x111 });
    { const p = new THREE.PlaneGeometry(1.9, 0.72); kit.geo(M.ttSign, p, { x: 100.83, y: g + 3.4, z: -80.5, ry: PI / 2, ao: false }); const q = new THREE.PlaneGeometry(1.9, 0.72); kit.geo(M.ttSign, q, { x: 100.67, y: g + 3.4, z: -80.5, ry: -PI / 2, ao: false }); }
    // traffic signal + rail need the kit too
    this.sig = trafficSignal(kit, grp, M, this.out);
    this.rail = new Rail(G, grp, kit, { ...M, vcol: M.vcol, tie: M.tie, lens: M.lens }, this.atlas, this.out);
    yard(kit, this.atlas, this.out); overShops(kit); this.kitMeshes = kit.build(grp);
    for (const m of this.kitMeshes) { m.castShadow = false; m.receiveShadow = true; if (m.material === M.winGlow) this.tagWindows(m); }
    // instanced props
    poles(grp, { wood: M.woodI, metal: M.metalI, wire: M.wire }, this.out);
    const sl = streetLights(grp, { metal: M.metalI, lens: M.lensStreet, pool: M.pool }, this.out); this.lightMeshes = sl;
    smallProps(grp, { vcol: M.vcol }, this.out); this.nBanks = snowbanks(grp, { snowV: M.snowV }, this.out);
    this.clear = makeClear(); const spots = treeSpots(this.clear); this.trees = new Trees(grp, spots, { tree: M.tree, impostor: M.impostor });
    for (const t of [...spots.bare, ...spots.pine]) this.out.colliders.push([t.x - 0.3, t.z - 0.3, t.x + 0.3, t.z + 0.3, 6]);
    grp.add(treelineRing(M.treeline));
    this.buildHouses(grp);
    // doors (business entrances): one instanced leaf mesh
    this.buildDoors(grp);
    // weather visuals
    this.clouds = cloudDome(); G.scene.add(this.clouds);
    const q = G.settings?.get?.('quality') || 'high'; this.snow = snowfall(q === 'low' ? 3500 : q === 'med' ? 6000 : 9000); grp.add(this.snow.pts);
    this.smoke = chimneySmoke(this.chimneys); grp.add(this.smoke.pts);
    this.fog = new THREE.FogExp2(0x8a9098, 0.004); G.scene.fog = this.fog;
    for (const o of grp.children) { o.castShadow = false; }
    this.applyWorld();
    this.minute(true);
    return this;
  }
  tagWindows(mesh) {
    const P = mesh.geometry.attributes.position; const a = new Float32Array(P.count); const rects = this.out.lit.map((l) => l.rect);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i); const z = P.getZ(i); let k = 15; rects.forEach((r, j) => { if (x > r[0] - 1.2 && x < r[2] + 1.2 && z > r[1] - 1.2 && z < r[3] + 1.2) k = j; }); a[i] = k; }
    mesh.geometry.setAttribute('aB', new THREE.BufferAttribute(a, 1));
  }
  buildHouses(grp) {
    const types = houseTypes(() => new Builder(this.M)); this.houseWin = []; this.chimneys = []; this.houses = L.HOUSES.map((h, i) => ({ ...h, sch: houseSchedule(i) }));
    types.forEach((T, ti) => { const list = this.houses.filter((h) => h.type === ti); if (!list.length) return; const tmp = new THREE.Group(); const meshes = T.kit.build(tmp);
      for (const m of meshes) { const im = new THREE.InstancedMesh(m.geometry, m.material, list.length); im.name = 'town:house' + ti + ':' + m.material.name; im.castShadow = false; im.receiveShadow = true;
        list.forEach((h, k) => { im.setMatrixAt(k, houseMatrix(h)); if (m.material === this.M.ruPanel) im.setColorAt(k, new THREE.Color(h.sch.col)); });
        if (m.material === this.M.houseWin) { const at = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); m.geometry.setAttribute('aLit', at); this.houseWin.push({ im, at, list }); }
        im.computeBoundingSphere(); grp.add(im); }
      for (const h of list) { const v = new THREE.Vector3(...T.chimney).applyMatrix4(houseMatrix(h)); if (h.sch.smoke) this.chimneys.push({ x: v.x, y: v.y, z: v.z }); }
    });
    for (const h of this.houses) { const r = L.houseRect(h); this.out.colliders.push([r[0], r[1], r[2], r[3], 14]); const d = L.houseDoor(h); const fx = -Math.sin(d.yaw); const fz = -Math.cos(d.yaw);
      const px = d.x + fx * 1.0 - 0.9; const pz = d.z + fz * 1.0; void px; void pz; }
  }
  buildDoors(grp) {
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0.5, 0.5, 0); const mat = new THREE.MeshStandardMaterial({ color: 0x9fb2bd, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.55, envMap: this.probe.texture }); this.envMats.push(mat);
    const solid = new THREE.MeshStandardMaterial({ color: 0x5d646a, roughness: 0.5, metalness: 0.4, envMap: this.probe.texture }); this.envMats.push(solid);
    const ds = this.out.doors; this.doorMesh = { glass: new THREE.InstancedMesh(geo, mat, ds.length), solid: new THREE.InstancedMesh(geo, solid, ds.length) }; let ng = 0; let ns = 0;
    this.doors = ds.map((d) => ({ ...d, open: false, a: 0, target: 0, coll: null, idx: d.glass ? ng++ : ns++ }));
    for (const im of Object.values(this.doorMesh)) { im.frustumCulled = false; im.name = 'town:doors'; grp.add(im); }
    this.doorMesh.glass.count = ng; this.doorMesh.solid.count = ns;
    for (const d of this.doors) this.applyDoor(d);
    const G = this.G;
    for (const d of this.doors) { const b = L.BUILDINGS.find((x) => x.id === d.id); const fx = -Math.sin(d.yaw); const fz = -Math.cos(d.yaw); const along = d.face === 'n' || d.face === 's';
      const box = along ? { min: [d.x - d.w / 2, g, d.z - 0.15], max: [d.x + d.w / 2, g + d.h, d.z + 0.15] } : { min: [d.x - 0.15, g, d.z - d.w / 2], max: [d.x + 0.15, g + d.h, d.z + d.w / 2] }; void fx; void fz;
      try { const e = G.interact.register({ id: 'town:' + d.id, kind: 'door', name: b.name, box, reach: 3.0, prompts: { use: 'Open', inspect: null }, data: { placeId: d.id, hours: b.hours },
        onUse: () => { this.setDoor(d.id, !d.open, 'player'); if (!d.locked) e.update({ prompts: { use: d.open ? 'Close' : 'Open', inspect: null } }); } }); d.entry = e; } catch (err) { console.warn('[town] door interactable', err); } }
  }
  applyDoor(d) {
    const im = d.glass ? this.doorMesh.glass : this.doorMesh.solid; const base = d.face === 'n' || d.face === 's' ? 0 : -PI / 2; const out = { n: 1, s: -1, e: 1, w: -1 }[d.face];
    const hx = d.face === 'n' || d.face === 's' ? d.x - d.w / 2 : d.x; const hz = d.face === 'n' || d.face === 's' ? d.z : d.z - d.w / 2;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(hx, g + 0.02, hz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), base + out * d.a * PI / 2 * 0.9), new THREE.Vector3(d.w - 0.04, d.h - 0.04, 0.06));
    im.setMatrixAt(d.idx, m); im.instanceMatrix.needsUpdate = true;
    const closed = d.a < 0.05; if (closed && !d.coll) d.coll = this.G.world.addCollider(d.face === 'n' || d.face === 's' ? [d.x - d.w / 2, d.z - 0.08, d.x + d.w / 2, d.z + 0.08, d.h] : [d.x - 0.08, d.z - d.w / 2, d.x + 0.08, d.z + d.w / 2, d.h]);
    if (!closed && d.coll) { d.coll(); d.coll = null; }
  }
  lockDoor(id, on = true, o = {}) {
    const d = this.doors.find((x) => x.id === id); if (!d) return false; on = !!on;
    if (on) { this.setDoor(id, false, 'lock'); d.lockMsg = o.message || 'Locked.'; d.entry?.update({ prompts: { use: o.prompt || 'Locked', inspect: null } }); }
    else d.entry?.update({ prompts: { use: d.open ? 'Close' : 'Open', inspect: null } });
    if (d.locked !== on) { d.locked = on; this.G.bus.emit(on ? 'town:doorLocked' : 'town:doorUnlocked', { id, forced: !!o.forced }); }
    if (!on && o.forced) this.setDoor(id, true, 'forced');
    return true;
  }
  setDoor(id, open, by = 'module') { const d = this.doors.find((x) => x.id === id); if (!d || d.open === open) return false; if (open && d.locked && by === 'player') { this.G.hud?.toast?.(d.lockMsg || 'Locked.', 'info', 3); return false; } d.open = open; d.target = open ? 1 : 0; d.lastUse = performance.now(); this.G.bus.emit(open ? 'door:open' : 'door:close', { id: 'town:' + id, by }); d.entry?.update({ prompts: { use: open ? 'Close' : 'Open', inspect: null } }); return true; }

  // world integration: colliders, zones, remove the core's invisible fence at +-60 m
  applyWorld() {
    const W = this.G.world;
    const fence = [[-60, -60, 60, -59], [-60, 59, 60, 60], [-60, -60, -59, 60], [59, -60, 60, 60]];
    for (const f of fence) { const i = W.colliders.findIndex((c) => c[0] === f[0] && c[1] === f[1] && c[2] === f[2] && c[3] === f[3]); if (i >= 0) { const [c] = W.colliders.splice(i, 1); this.removers.push(() => W.colliders.push(c)); } }
    for (const c of this.out.colliders) this.removers.push(W.addCollider(c));
    // a soft edge of the world: you can walk into the fields up to 230 m
    for (const c of [[-232, -232, 232, -230], [-232, 230, 232, 232], [-232, -232, -230, 232], [230, -232, 232, 232]]) this.removers.push(W.addCollider([...c, 3]));
    for (const z of [...this.out.zones, { id: L.PARK.id, name: L.PARK.name, rect: { x0: L.PARK.rect[0], z0: L.PARK.rect[1], x1: L.PARK.rect[2], z1: L.PARK.rect[3] }, indoor: false },
      { id: 'grain_elevator', name: 'Harlan Valley Grain Co-op', rect: { x0: 62, z0: 102, x1: 106, z1: 140 }, indoor: false }, { id: 'railroad', name: 'Railroad tracks', rect: { x0: -330, z0: 92, x1: 330, z1: 98 }, indoor: false },
      { id: 'downtown', name: 'Downtown Pierceton (Marlow Pike)', rect: { x0: 66, z0: -145, x1: 160, z1: -36 }, indoor: false }]) {
      const r = z.rect; W.zones.push({ id: z.id, name: z.name, owner: null, rect: r, center: { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }, indoor: z.indoor, town: true });
    }
  }
  dispose() { for (const f of this.removers) f(); this.G.scene.remove(this.group); this.G.scene.remove(this.clouds); if (this.G.scene.fog === this.fog) this.G.scene.fog = null; }

  // ---------------- per game minute: weather plan, window lights, time/temp sign ----------------
  minute(force = false) {
    const G = this.G; const C = G.clock; const min = C.minuteOfDay(); const date = C.date();
    if (!this.weather.plan || this.weather.plan.date !== date) this.weather.plan = dayPlan(date, G.seed?.calendar?.weather || []);
    const w = this.weather.override || weatherAt(this.weather.plan, min); this.weather.kind = this.weather.override?.kind || this.weather.plan.kind; this.weather.snowTarget = w.snow; this.weather.cloudTarget = w.cloud;
    if (force) { this.weather.snow = w.snow; this.weather.cloud = w.cloud; }
    const h = min / 60; const base = 21 + 7 * Math.cos(((h - 15) / 24) * 2 * PI); this.weather.tempF = Math.round(base + (this.weather.cloud > 0.7 ? 5 : -4) * (h < 8 || h > 18 ? 1 : 0.4) + (this.weather.snow > 0.2 ? 4 : 0));
    const dark = C.sun.elevation < 1.5 + 3 * this.weather.cloud;
    // business windows + door lights
    this.out.lit.forEach((b, i) => { const open = openAt(b.hours, min); this.uLit.value[i] = open ? (dark ? 0.5 : 0.06) : (dark ? 0.04 : 0); });
    this.uOver.value = dark ? (min > 390 && min < 1400 ? 0.8 : 0.15) : 0;
    // houses: on in the dark when someone is up
    for (const hw of this.houseWin) { hw.list.forEach((h, k) => { const s = h.sch; const awake = !s.away && min / 60 < s.eveOff && min / 60 >= s.mornOn; hw.at.setX(k, dark && awake ? 0.7 + ((k * 7) % 5) * 0.08 : (dark && (k % 4 === 0) ? 0.12 : 0)); }); hw.at.needsUpdate = true; }
    // time / temp sign
    const x = this.ttCanvas.getContext('2d'); x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#ffb000'; x.shadowColor = '#ff8000'; x.shadowBlur = 8; x.font = '700 40px "DejaVu Sans Mono", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const t = C.time(); const hh = +t.slice(0, 2); x.fillText(this.ttFlip ? `${Math.round((this.weather.tempF - 32) / 1.8)}°C` : `${hh}:${t.slice(3)}`, 128, 50); this.ttFlip = !this.ttFlip; this.ttTex.needsUpdate = true;
  }

  // ---------------- per frame ----------------
  update(dt) {
    const G = this.G; const C = G.clock; this.t += dt; WU.uTime.value = this.t; TU.uTime.value = this.t;
    const m = Math.floor(C.t); if (m !== this.lastMin) { this.minute(this.lastMin < 0 || Math.abs(m - this.lastMin) > 30); this.lastMin = m; }
    const W = this.weather; const k = Math.min(1, dt * 0.05 * Math.max(1, C.speed)); W.snow += (W.snowTarget - W.snow) * k; W.cloud += (W.cloudTarget - W.cloud) * k;
    WU.uCloud.value = W.cloud; const day = C.sun.day; const elev = C.sun.elevation;
    // overcast dims the core sun (core sets it every frame before modules update; we scale it after)
    const sun = this.sunLight ||= G.scene.children.find((o) => o.isDirectionalLight && o.castShadow !== undefined && o.shadow?.mapSize?.x >= 1024);
    const dim = 1 - 0.78 * THREE.MathUtils.smoothstep(W.cloud, 0.45, 0.95); if (sun) sun.intensity *= dim;
    SUNU_COL_SCALE(dim);
    // fog: thicker in snow; almost none indoors (the shop or a town building)
    const cam = G.camera.getWorldPosition(this._cam ||= new THREE.Vector3()); const indoor = G.world.inside(cam.x, cam.z) || this.out.zones.some((z) => cam.x > z.rect.x0 && cam.x < z.rect.x1 && cam.z > z.rect.z0 && cam.z < z.rect.z1);
    // eyes adapt outdoors on a bright snowy day (core sets the exposure each frame; we scale it after, outdoors only)
    this.adapt += ((indoor ? 1 : 1 - 0.3 * day * (1 - 0.35 * W.cloud)) - this.adapt) * Math.min(1, dt * 1.5); G.renderer.toneMappingExposure *= this.adapt;
    this.fog.density = indoor ? 0.0008 : 0.0016 + 0.0026 * W.cloud + 0.011 * W.snow; fogColour(this.fog.color, C.sun.dir.y, day, W.cloud);
    // lights: photocells
    const night = 1 - THREE.MathUtils.smoothstep(elev, -1 + 3 * W.cloud, 4 + 3 * W.cloud); WU.uNight.value = night;
    this.M.lensStreet.color.setScalar(0.06 + 9 * night); this.M.pool.uniforms.uOn.value = night; this.M.lampGlow.emissiveIntensity = 3.2 * night; this.M.signLit.emissiveIntensity = 0.35 + 1.6 * night; this.M.signLitPlain.emissiveIntensity = 0.25 + 1.4 * night;
    const intLit = 0.25 + 0.55 * Math.max(day, 0.6 * night); this.M.interior.color.setScalar(intLit); this.M.interiorFloor.color.setScalar(intLit * 0.85);
    this.M.ttSign.emissiveIntensity = 0.8 + 1.4 * night;
    // snowfall + smoke
    const S = this.snow; S.U.uCam.value.copy(cam); S.U.uLight.value = 0.25 + 0.75 * day + 0.35 * night; S.pts.geometry.setDrawRange(0, Math.floor(S.n * Math.min(1, W.snow * 1.1))); S.pts.visible = W.snow > 0.02;
    const inB = indoor ? this.out.zones.find((z) => cam.x > z.rect.x0 && cam.x < z.rect.x1 && cam.z > z.rect.z0 && cam.z < z.rect.z1) : null; S.U.uHole2.value.set(inB ? inB.rect.x0 : 0, inB ? inB.rect.z0 : 0, inB ? inB.rect.x1 : 0, inB ? inB.rect.z1 : 0);
    this.smoke.U.uLight.value = 0.2 + 0.8 * day + 0.25 * night;
    TU.uSlush.value = Math.min(1, 0.35 + W.snow * 0.9); TU.uFresh.value = Math.min(1, W.snow * 1.5);
    if (this.probe.refresh()) { /* env swapped through listeners */ }
    // traffic signal
    this.updateSignal(dt);
    // trees LOD, rail, doors
    this.trees.update(cam, dt); this.rail.update(dt, cam);
    for (const d of this.doors) { if (d.a !== d.target) { d.a += Math.sign(d.target - d.a) * Math.min(Math.abs(d.target - d.a), dt * 2.2); this.applyDoor(d); }
      if (d.open && d.lastUse && performance.now() - d.lastUse > 6000 && Math.hypot(G.player.position.x - d.x, G.player.position.z - d.z) > 2.5) { this.setDoor(d.id, false, 'auto'); } }
  }
  signalState(node = 'T_HWY') {
    const S = L.SIGNALS.find((s) => s.node === node); if (!S) return null; const min = this.G.clock.minuteOfDay(); const nf = S.nightFlash;
    if (nf && openAt([nf.from, nf.to], min)) { const on = (performance.now() / 1000) % 1.2 < 0.6; return { ns: nf.ns, ew: nf.ew, flash: true, on }; }
    const p = S.phases[this.signal.phase]; return { ns: p.ns, ew: p.ew, flash: false, on: true, remaining: p.s - this.signal.t };
  }
  updateSignal(dt) {
    const S = L.SIGNALS[0]; this.signal.t += dt; if (this.signal.t > S.phases[this.signal.phase].s) { this.signal.t = 0; this.signal.phase = (this.signal.phase + 1) % S.phases.length; this.G.bus.emit('town:signal', { node: S.node, ...this.signalState() }); }
    const st = this.signalState(); const im = this.sig.mesh; const c = new THREE.Color(); const RGB = { red: [9, 0.4, 0.25], yellow: [9, 5.5, 0.4], green: [0.6, 8, 4] };
    this.sig.lamps.forEach((l, i) => { const want = st[l.dir]; const on = want === l.col && st.on; const v = RGB[l.col]; im.setColorAt(i, on ? c.setRGB(v[0], v[1], v[2]) : c.setRGB(v[0] * 0.012, v[1] * 0.012, v[2] * 0.012)); }); im.instanceColor.needsUpdate = true;
  }
}
