// Ground: one snow terrain plane (mask-driven: snow where the mask is white, discarded over roads / lots / the shop's own
// paving), road strips with slush + lane markings drawn analytically in ONE shader, lots and drives, sidewalks, the
// frozen pond. Draw calls: terrain 1, roads+lots 1, sidewalks 1, pond 1.
import * as THREE from 'three';
import * as L from './layout.js';

const g = L.GROUND; const B = L.BOUNDS; const MS = 2048; const SPAN = B.x1 - B.x0;
const px = (x) => ((x - B.x0) / SPAN) * MS; const pz = (z) => ((z - B.z0) / SPAN) * MS; const pm = (m) => (m / SPAN) * MS;

// core property: paved everywhere except its grass verges (snow) and the truck well (lower ground)
const CORE_GRASS = [[-40, -26, -14, -12], [16, -26, 40, -12], [-40, -12, -14.5, 9], [20, -10, 40, 30]];
const CORE_WELL = [-17, 9, -2, 42];
const CORE_NEIGHBOURS = [[-56, -17, -40, 13], [39, 1, 53, 23]]; // the core's two plain buildings just outside the line

// which nodes are true intersections (axis-aligned roads) -> patch rect and per-edge trims
function intersections() {
  const out = {};
  for (const n of L.NODES) {
    const es = L.EDGES.filter((e) => (e.a === n.id || e.b === n.id) && e.cls !== 'drive'); if (es.length < 3 && !(es.length === 2 && L.edgeGeom(es[0]).dx !== L.edgeGeom(es[1]).dx && L.edgeGeom(es[0]).dz !== L.edgeGeom(es[1]).dz)) continue;
    let wx = 0; let wz = 0; for (const e of es) { const G = L.edgeGeom(e); if (Math.abs(G.dx) > 0.5) wz = Math.max(wz, e.width); else wx = Math.max(wx, e.width); }
    out[n.id] = { x: n.x, z: n.z, hx: wx / 2, hz: wz / 2 };
  }
  return out;
}
export const INTER = intersections();
export function edgeTrim(e, end) { const id = end === 'a' ? e.a : e.b; const I = INTER[id]; if (I) { const G = L.edgeGeom(e); return Math.abs(G.dx) > 0.5 ? I.hx : I.hz; }
  if (e.cls === 'drive' && end === 'a') { const main = L.EDGES.find((x) => x !== e && (x.a === id || x.b === id)); return main ? main.width / 2 : 0; } return 0; }

// house driveways (paved, from the road edge to the side of the house)
export function houseDriveways() {
  const out = [];
  for (const h of L.HOUSES) {
    const r = L.houseRect(h); let q;
    if (h.face === 'e') q = [r[2] - 4, r[3] + 0.4, -105, r[3] + 3.4];
    else if (h.face === 'w') q = [-95, r[3] + 0.4, r[0] + 4, r[3] + 3.4];
    else if (h.face === 's') { const edge = h.z < -100 ? -115 : -36; q = [r[2] + 0.4, r[3] - 4, r[2] + 3.4, edge]; }
    else q = [r[2] + 0.4, -105, r[2] + 3.4, r[1] + 4];
    out.push({ rect: [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])], house: h.id });
  }
  return out;
}

// rect between a lot and the road edge at each curb cut
export function curbDrives() {
  const out = [];
  for (const [lotId, x, z] of L.CURB_CUTS) { const lot = L.LOTS.find((l) => l.id === lotId); const [x0, z0, x1, z1] = lot.rect; const w = 6.5;
    if (x >= x0 && x <= x1) out.push(z < z0 ? [x - w / 2, z, x + w / 2, z0] : [x - w / 2, z1, x + w / 2, z]);
    else out.push(x < x0 ? [x, z - w / 2, x0, z + w / 2] : [x1, z - w / 2, x, z + w / 2]); }
  return out;
}

// ---------------- the mask ----------------
export function paintMask() {
  const c = document.createElement('canvas'); c.width = c.height = MS; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, MS, MS); x.fillStyle = '#000'; x.strokeStyle = '#000';
  const rect = (r, pad = 0) => x.fillRect(px(r[0] - pad), pz(r[1] - pad), pm(r[2] - r[0] + 2 * pad), pm(r[3] - r[1] + 2 * pad));
  // property: paved except the grass (snow), well always paved
  rect([L.PROPERTY.x0, L.PROPERTY.z0, L.PROPERTY.x1, L.PROPERTY.z1]); x.fillStyle = '#fff'; for (const r of CORE_GRASS) rect(r, -0.1); x.fillStyle = '#000'; rect(CORE_WELL);
  for (const r of CORE_NEIGHBOURS) rect(r, -0.2);
  for (const e of L.EDGES) { const G = L.edgeGeom(e); const w = e.width - 0.5; x.lineWidth = pm(w); x.lineCap = 'butt'; x.beginPath(); x.moveTo(px(G.a.x), pz(G.a.z)); x.lineTo(px(G.b.x), pz(G.b.z)); x.stroke(); }
  for (const I of Object.values(INTER)) rect([I.x - I.hx, I.z - I.hz, I.x + I.hx, I.z + I.hz], -0.25);
  for (const l of L.LOTS) rect(l.rect, -0.3); for (const r of curbDrives()) rect(r, -0.1); for (const d of houseDriveways()) rect(d.rect, -0.1);
  for (const w of L.WALKS) { x.lineWidth = pm(w.w + 0.15); x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath(); w.pts.forEach(([X, Z], i) => (i ? x.lineTo(px(X), pz(Z)) : x.moveTo(px(X), pz(Z)))); x.stroke(); }
  for (const [a, b] of L.CROSSWALKS) { x.lineWidth = pm(2.5); x.beginPath(); x.moveTo(px(a[0]), pz(a[1])); x.lineTo(px(b[0]), pz(b[1])); x.stroke(); }
  for (const b of L.BUILDINGS) rect(b.rect, 0.1); for (const h of L.HOUSES) rect(L.houseRect(h), 0.05);
  const P = L.PARK.pond; x.beginPath(); x.ellipse(px(P.x), pz(P.z), pm(P.rx - 0.4), pm(P.rz - 0.4), 0, 0, 7); x.fill();
  x.fillRect(px(L.RAIL.x0 < B.x0 ? B.x0 : L.RAIL.x0), pz(L.RAIL.z - 1.6), MS, pm(3.2)); x.fillRect(px(L.RAIL.siding.x0 - 10), pz(L.RAIL.siding.z - 1.6), pm(L.RAIL.siding.x1 - L.RAIL.siding.x0 + 20), pm(3.2));
  x.fillStyle = '#fff'; x.fillRect(0, 0, MS, 2); x.fillRect(0, MS - 2, MS, 2); x.fillRect(0, 0, 2, MS); x.fillRect(MS - 2, 0, 2, MS); // clamp-to-edge = snow outside
  // dirt: plow spray along roads, grime near lots (512 px, blurred)
  const d = document.createElement('canvas'); d.width = d.height = 512; const y = d.getContext('2d'); const k = 512 / MS;
  y.fillStyle = '#000'; y.fillRect(0, 0, 512, 512); y.filter = 'blur(5px)'; y.strokeStyle = '#fff'; y.fillStyle = '#fff';
  for (const e of L.EDGES) { const G = L.edgeGeom(e); y.globalAlpha = e.cls === 'state' ? 0.9 : e.cls === 'county' ? 0.75 : 0.5; y.lineWidth = pm(e.width + 5) * k; y.beginPath(); y.moveTo(px(G.a.x) * k, pz(G.a.z) * k); y.lineTo(px(G.b.x) * k, pz(G.b.z) * k); y.stroke(); }
  y.globalAlpha = 0.45; for (const l of L.LOTS) y.fillRect((px(l.rect[0]) - 6) * k, (pz(l.rect[1]) - 6) * k, (pm(l.rect[2] - l.rect[0]) + 12) * k, (pm(l.rect[3] - l.rect[1]) + 12) * k);
  y.globalAlpha = 0.35; y.fillRect(px(L.PROPERTY.x0) * k, pz(L.PROPERTY.z0) * k, pm(L.PROPERTY.x1 - L.PROPERTY.x0) * k, pm(L.PROPERTY.z1 - L.PROPERTY.z0) * k);
  const tm = new THREE.CanvasTexture(c); tm.colorSpace = THREE.NoColorSpace; tm.flipY = false; tm.wrapS = tm.wrapT = THREE.ClampToEdgeWrapping; tm.generateMipmaps = false; tm.minFilter = THREE.LinearFilter; // no mips: far grazing samples must not average snow with paving
  const td = new THREE.CanvasTexture(d); td.colorSpace = THREE.NoColorSpace; td.flipY = false; td.wrapS = td.wrapT = THREE.ClampToEdgeWrapping;
  return { mask: tm, dirt: td, canvas: c };
}

const NOISE = `float tnH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float tnN(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(tnH(i), tnH(i + vec2(1, 0)), f.x), mix(tnH(i + vec2(0, 1)), tnH(i + vec2(1, 1)), f.x), f.y); }
  float tnF(vec2 p) { return tnN(p) * 0.5 + tnN(p * 2.1) * 0.3 + tnN(p * 4.7) * 0.2; }`;
export const TU = { uSlush: { value: 0.5 }, uFresh: { value: 0.0 }, uTime: { value: 0 } }; // weather -> ground

// ---------------- snow terrain ----------------
export function makeTerrain(maskTex, dirtTex, env) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, envMap: env, envMapIntensity: 1.0 });
  m.alphaToCoverage = true; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; m.name = 'town_snow'; // offset: wins over the core's grass 3 cm below
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMask = { value: maskTex }; sh.uniforms.uDirt = { value: dirtTex }; sh.uniforms.uFresh = TU.uFresh;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uMask; uniform sampler2D uDirt; uniform float uFresh;\n${NOISE}`)
      .replace('#include <map_fragment>', `
        vec2 mUv = (vBPWorld.xz - vec2(${B.x0.toFixed(1)}, ${B.z0.toFixed(1)})) / ${SPAN.toFixed(1)};
        float msk = (mUv.x < 0.002 || mUv.y < 0.002 || mUv.x > 0.998 || mUv.y > 0.998) ? 1.0 : texture2D(uMask, mUv).r; float a = smoothstep(0.38, 0.62, msk); if (a < 0.02) discard;
        float n = tnF(vBPWorld.xz * 0.35); float n2 = tnF(vBPWorld.xz * 3.1);
        float dirt = texture2D(uDirt, clamp(mUv, 0.0, 1.0)).r * (0.55 + 0.6 * n) * (1.0 - uFresh * 0.75);
        vec3 snow = vec3(0.53, 0.56, 0.61) * (0.92 + 0.12 * n + 0.04 * n2);
        snow = mix(snow, vec3(0.50, 0.48, 0.45), clamp(dirt * 0.75, 0.0, 0.8));
        diffuseColor.rgb = snow; diffuseColor.a = a;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = 0.72 + 0.22 * n2;');
  };
  m.customProgramCacheKey = () => 'townSnow';
  const geo = new THREE.PlaneGeometry(1800, 1800, 1, 1); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m); mesh.position.y = g + 0.05; mesh.receiveShadow = true; mesh.name = 'town:terrain'; mesh.frustumCulled = false;
  return mesh;
}

// ---------------- roads, lots, intersections (one geometry) ----------------
export function makeRoads(asphaltMap, env) {
  const P = []; const UV = []; const R4 = []; const M4 = []; const I = [];
  const quad = (c, uv, road, mark) => { const b = P.length / 3; for (let i = 0; i < 4; i++) { P.push(c[i][0], c[i][1], c[i][2]); UV.push(uv[i][0], uv[i][1]); R4.push(...road); M4.push(...mark); } I.push(b, b + 2, b + 1, b, b + 3, b + 2); };
  const Y = g + 0.035; const YL = g + 0.03;
  // edges (split into <= 25 m pieces so frustum culling of the one mesh is irrelevant but precision stays good)
  for (const e of L.EDGES) {
    const G = L.edgeGeom(e); const ta = edgeTrim(e, 'a'); const tb = edgeTrim(e, 'b'); const len = G.len - ta - tb; if (len <= 0.1) continue;
    const w = e.width; const mode = e.cls === 'drive' ? 1 : 0;
    const centre = e.cls === 'state' ? 2 : e.cls === 'county' ? (e.mph >= 40 ? 1 : 2) : 0; const edge = e.cls === 'state' || e.cls === 'county' ? (e.parkingLane ? 2 : 1) : 0;
    const na = L.nodeById(e.a); const nb = L.nodeById(e.b);
    const stopA = (na.ctl === 'signal' || na.ctl === 'allstop' || (na.stopFrom || []).includes(e.id)) && !!INTER[e.a] || (na.stopFrom || []).includes(e.id) ? 1 : 0;
    const stopB = (nb.ctl === 'signal' || nb.ctl === 'allstop' || (nb.stopFrom || []).includes(e.id)) ? 1 : 0;
    const xw = (end) => { const N = end === 'a' ? G.a : G.b; const sgn = end === 'a' ? 1 : -1; const tr = end === 'a' ? ta : tb;
      return L.CROSSWALKS.some(([p, q]) => { const mx = (p[0] + q[0]) / 2 - N.x; const mz = (p[1] + q[1]) / 2 - N.z; const along = (mx * G.dx + mz * G.dz) * sgn; const lat = Math.abs(mx * G.nx + mz * G.nz); return lat < 1 && along > tr && along < tr + 5; }) ? 2 : 0; };
    const xa = xw('a'); const xb = xw('b');
    const road = [mode, w, len, e.laneOff]; const mark = [centre, edge, stopA + xa, stopB + xb];
    const n = Math.max(1, Math.ceil(len / 25));
    for (let k = 0; k < n; k++) { const u0 = (len * k) / n; const u1 = (len * (k + 1)) / n; const s0 = ta + u0; const s1 = ta + u1;
      const p = (s, v) => [G.a.x + G.dx * s + G.nx * v, Y, G.a.z + G.dz * s + G.nz * v];
      quad([p(s0, -w / 2), p(s1, -w / 2), p(s1, w / 2), p(s0, w / 2)], [[u0, -w / 2], [u1, -w / 2], [u1, w / 2], [u0, w / 2]], mode === 1 ? [1, w, len, 0] : road, mode === 1 ? [0, 0, 0, 0] : mark); }
  }
  for (const Iq of Object.values(INTER)) { const { x, z, hx, hz } = Iq; quad([[x - hx, Y, z - hz], [x + hx, Y, z - hz], [x + hx, Y, z + hz], [x - hx, Y, z + hz]], [[x - hx, z - hz], [x + hx, z - hz], [x + hx, z + hz], [x - hx, z + hz]], [2, 0, 0, 0], [0, 0, 0, 0]); }
  const flat = (r, y = YL) => quad([[r[0], y, r[1]], [r[2], y, r[1]], [r[2], y, r[3]], [r[0], y, r[3]]], [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], [1, 0, 0, 0], [0, 0, 0, 0]);
  for (const l of L.LOTS) flat(l.rect); for (const r of curbDrives()) flat(r, YL - 0.004); for (const d of houseDriveways()) flat(d.rect, YL - 0.004);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aUV', new THREE.Float32BufferAttribute(UV, 2));
  geo.setAttribute('aRoad', new THREE.Float32BufferAttribute(R4, 4)); geo.setAttribute('aMark', new THREE.Float32BufferAttribute(M4, 4)); geo.setIndex(I); geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: asphaltMap, roughness: 0.9, envMap: env, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); m.name = 'town_road';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSlush = TU.uSlush;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUV; attribute vec4 aRoad; attribute vec4 aMark; varying vec2 vRU; varying vec4 vRoad; varying vec4 vMark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRU = aUV; vRoad = aRoad; vMark = aMark;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vRU; varying vec4 vRoad; varying vec4 vMark; uniform float uSlush;\n${NOISE}
      float band(float x, float a, float b) { float w = fwidth(x) * 0.75 + 1e-4; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }`)
      .replace('#include <map_fragment>', `
        vec2 wp = vBPWorld.xz; vec4 asph = texture2D(map, wp * 0.25); vec3 base = asph.rgb * 0.95;
        float n = tnF(wp * 0.5); float n2 = tnF(wp * 2.3 + 7.0); float mode = vRoad.x; float W = vRoad.y; float len = vRoad.z; float lo = vRoad.w;
        float u = vRU.x; float v = vRU.y; float av = abs(v); float slush; float wet; float paint = 0.0; vec3 pc = vec3(0.86, 0.86, 0.84);
        if (mode < 0.5) {
          float dl = min(abs(v - lo), abs(v + lo)); float track = 1.0 - smoothstep(0.22, 0.5, abs(dl - 0.85));
          float edge = smoothstep(W * 0.5 - 1.3, W * 0.5 - 0.05, av); float mid = 1.0 - smoothstep(0.15, 0.9, av);
          slush = clamp(0.26 * (0.35 + n) + edge * 0.9 + mid * 0.3 - track * 0.75, 0.0, 1.0) * (0.4 + 0.7 * uSlush); wet = track;
          // centre line: 1 = dashed yellow, 2 = double yellow
          if (vMark.x > 1.5) { paint = max(band(v, 0.08, 0.2), band(v, -0.2, -0.08)); pc = vec3(0.85, 0.62, 0.12); }
          else if (vMark.x > 0.5) { paint = band(v, -0.07, 0.07) * step(fract(u / 12.0), 0.25); pc = vec3(0.85, 0.62, 0.12); }
          float ew = vMark.y > 1.5 ? lo + 1.75 : W * 0.5 - 0.35;
          if (vMark.y > 0.5) { float e2 = max(band(v, ew - 0.06, ew + 0.06), band(v, -ew - 0.06, -ew + 0.06)); if (e2 > paint) { paint = e2; pc = vec3(0.86, 0.86, 0.84); } }
          // stop bars / crosswalks at either end (flag 1 = stop bar, +2 = crosswalk before it)
          float ea = vMark.z; float eb = vMark.w; float ua = u; float ub = len - u;
          if (ea > 0.5) { float o = ea > 1.5 ? 4.6 : 0.8; if (ea > 1.5) { float zz = band(ua, 1.0, 4.0) * step(0.5, fract(v / 1.2)) * step(av, W * 0.5 - 0.3); paint = max(paint, zz); }
            if (mod(ea, 2.0) > 0.5) paint = max(paint, band(ua, o, o + 0.45) * band(v, -W * 0.5 + 0.3, 0.0)); }
          if (eb > 0.5) { float o = eb > 1.5 ? 4.6 : 0.8; if (eb > 1.5) { float zz = band(ub, 1.0, 4.0) * step(0.5, fract(v / 1.2)) * step(av, W * 0.5 - 0.3); paint = max(paint, zz); }
            if (mod(eb, 2.0) > 0.5) paint = max(paint, band(ub, o, o + 0.45) * band(v, 0.0, W * 0.5 - 0.3)); }
        } else if (mode < 1.5) { slush = clamp(0.35 + 0.55 * n - 0.25 * smoothstep(0.55, 0.7, n2), 0.0, 1.0) * (0.7 + 0.4 * uSlush); wet = 0.3 * (1.0 - n); }
        else { slush = clamp(0.25 + 0.5 * (n - 0.45), 0.0, 1.0) * (0.6 + 0.5 * uSlush); wet = 0.6; }
        paint *= (1.0 - smoothstep(0.35, 0.85, slush)) * (0.75 + 0.25 * n2);
        vec3 col = mix(base, base * 0.55, wet * 0.8);
        col = mix(col, pc * (0.8 + 0.2 * n2), paint * 0.9);
        vec3 sl = mix(vec3(0.42, 0.43, 0.44), vec3(0.64, 0.67, 0.71), smoothstep(0.4, 0.95, slush)) * (0.9 + 0.15 * n2);
        col = mix(col, sl, smoothstep(0.25, 0.75, slush));
        diffuseColor.rgb = col; float gRough = mix(mix(0.9, 0.42, wet * (1.0 - slush)), 0.8, smoothstep(0.3, 0.8, slush));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;');
  };
  m.customProgramCacheKey = () => 'townRoad';
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.name = 'town:roads'; mesh.frustumCulled = false; return mesh;
}

// ---------------- sidewalks (raised 7 cm concrete), crosswalk ramps are flush ----------------
export function sidewalkParts(kit) {
  for (const w of L.WALKS) {
    for (let i = 0; i < w.pts.length - 1; i++) { const [ax, az] = w.pts[i]; const [bx, bz] = w.pts[i + 1]; const dx = bx - ax; const dz = bz - az; const len = Math.hypot(dx, dz); const ang = Math.atan2(dx, dz);
      kit.box(w.path ? 'gravel' : 'concrete', w.w, 0.1, len + (w.path ? 0.4 : w.w * 0.5), (ax + bx) / 2, g + 0.02, (az + bz) / 2, { ry: ang, col: w.path ? 0xb9b2a8 : 0xc9c6c0, ao: false }); }
  }
}
export function makePond(env) {
  const P = L.PARK.pond; const geo = new THREE.CircleGeometry(1, 48); geo.rotateX(-Math.PI / 2); geo.scale(P.rx, 1, P.rz);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0, envMap: env, envMapIntensity: 1.2 }); m.name = 'town_ice';
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`).replace('#include <map_fragment>', `
      float n = tnF(vBPWorld.xz * 0.4); float n2 = tnF(vBPWorld.xz * 3.0); float snowp = smoothstep(0.5, 0.75, n + 0.2 * n2);
      diffuseColor.rgb = mix(vec3(0.33, 0.40, 0.46) * (0.85 + 0.3 * n2), vec3(0.80, 0.84, 0.89), snowp); float gR = mix(0.12, 0.8, snowp);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;'); };
  m.customProgramCacheKey = () => 'townIce';
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(P.x, g + 0.03, P.z); mesh.receiveShadow = true; mesh.name = 'town:pond'; return mesh;
}
