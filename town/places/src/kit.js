// Interior kit: builds one enterable interior as a self-contained "pocket" scene, far from the town (the door outside
// is a portal). Geometry is boxes / cylinders / any BufferGeometry, merged per material (one draw call per material).
// Lighting is a small per-interior bake done in JS on first entry: per-vertex irradiance from the interior's lamps
// (layer L, switched with the opening hours) and the windows (layer D, scaled by daylight) with ray-traced shadows
// against the room's boxes, plus hemisphere AO. It is drawn as emissive = albedo x baked irradiance, so the game's
// sun (which has no shadow coverage out here) never lights the static interior; people and loose props get the
// interior's own reflection/ambient probe and a key light (see places.js "interior lighting mode").
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const LIN = lin;

// ---------------- materials ----------------
// kind: 'baked' (default), 'metal' (env reflections + baked tint), 'glow' (unlit emissive), 'glass'
export function bakedMaterial(name, o = {}) {
  const white = makeWhite();
  const m = new THREE.MeshStandardMaterial({ color: o.metal ? (o.metalColor ?? 0xb8bcc2) : 0x000000, metalness: o.metal ? 1 : 0, roughness: o.roughness ?? 0.85,
    emissive: 0xffffff, emissiveMap: o.map || white, normalMap: o.normalMap || null, envMapIntensity: o.env ?? (o.metal ? 0.9 : 0.35), side: o.side ?? THREE.FrontSide,
    transparent: !!o.transparent, opacity: o.opacity ?? 1, depthWrite: o.transparent ? false : true });
  if (o.normalMap) m.normalScale = new THREE.Vector2(o.normalScale ?? 0.5, o.normalScale ?? 0.5);
  m.name = 'places:' + name; m.userData.places = { lamp: { value: 1 }, day: { value: 1 }, gain: { value: o.gain ?? 1 } };
  const U = m.userData.places;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlLamp = U.lamp; sh.uniforms.uPlDay = U.day; sh.uniforms.uPlGain = U.gain;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bakeL; attribute vec3 bakeD; attribute vec3 tint; varying vec3 vPlBake; varying vec3 vPlTint; uniform float uPlLamp; uniform float uPlDay; uniform float uPlGain;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlBake = (bakeL * uPlLamp + bakeD * uPlDay) * uPlGain; vPlTint = tint;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlBake; varying vec3 vPlTint;')
      .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
        vec4 plAlb = texture2D( emissiveMap, vEmissiveMapUv );
        totalEmissiveRadiance = plAlb.rgb * vPlTint * vPlBake${o.metal ? ' * 0.35' : ''};
        #endif`);
  };
  m.customProgramCacheKey = () => 'placesBaked' + (o.metal ? 'M' : '');
  return m;
}
let _white = null;
function makeWhite() { if (_white) return _white; const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 4); _white = new THREE.CanvasTexture(c); _white.colorSpace = THREE.SRGBColorSpace; return _white; }

// ---------------- the room builder ----------------
export class Room {
  constructor(id, { W, D, H = 3.2 }) {
    this.id = id; this.W = W; this.D = D; this.H = H;
    this.parts = new Map(); // matKey -> { mat, pos:[], nor:[], uv:[], tint:[], idx:[], bake: true }
    this.mats = {}; this.occ = []; this.solids = []; this.lights = []; this.extra = []; this.ambient = { L: [0.03, 0.03, 0.03], D: [0.02, 0.022, 0.026] };
  }
  mat(key, material, o = {}) { this.mats[key] = { material, uv: o.uv ?? 1, bake: o.bake !== false }; return this; }
  // world-ish box mapping: metres / uvScale per repeat
  _push(key, geo, tint, o = {}) {
    const M = this.mats[key]; if (!M) throw new Error('no material ' + key);
    let P = this.parts.get(key); if (!P) this.parts.set(key, (P = { M, pos: [], nor: [], uv: [], tint: [], idx: [] }));
    const g = geo.index ? geo : geo; const pa = g.attributes.position; const na = g.attributes.normal; const base = P.pos.length / 3; const us = o.uv ?? M.uv;
    const t = tint ? (Array.isArray(tint) ? tint : lin(tint)) : [1, 1, 1];
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), nx = na.getX(i), ny = na.getY(i), nz = na.getZ(i);
      P.pos.push(x, y, z); P.nor.push(nx, ny, nz);
      let u, v; const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (o.uvAttr && g.attributes.uv) { u = g.attributes.uv.getX(i); v = g.attributes.uv.getY(i); }
      else if (ay >= ax && ay >= az) { u = x / us; v = z / us; } else if (ax >= az) { u = z / us; v = y / us; } else { u = x / us; v = y / us; }
      P.uv.push(u + (o.uvOff?.[0] || 0), v + (o.uvOff?.[1] || 0)); P.tint.push(t[0], t[1], t[2]);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) P.idx.push(base + g.index.getX(i)); else for (let i = 0; i < pa.count; i++) P.idx.push(base + i);
  }
  // axis-aligned box in room coordinates. o: tint, solid (collider; true or height), occ (shadow caster, default true if > 0.25 m),
  // step (subdivision, default 0.35 m for big faces), skip: { px, nx, py, ny, pz, nz } faces to drop, uv: metres per repeat, uvAttr
  box(x0, y0, z0, x1, y1, z1, key, o = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0; const st = o.step ?? 0.35;
    const seg = (L) => Math.max(1, Math.min(48, Math.round(L / st)));
    const geo = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d)); geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    let g = geo; if (o.skip) g = dropFaces(geo, o.skip);
    this._push(key, g, o.tint, o);
    if (o.occ ?? (Math.max(w, h, d) > 0.25)) this.occ.push([x0, y0, z0, x1, y1, z1]);
    if (o.solid) this.solids.push([x0, z0, x1, z1, typeof o.solid === 'number' ? o.solid : y1]);
    return this;
  }
  cyl(x, z, y0, y1, r, key, o = {}) {
    const geo = new THREE.CylinderGeometry(o.r1 ?? r, r, y1 - y0, o.seg ?? 14, 1, !!o.open); geo.translate(x, (y0 + y1) / 2, z);
    this._push(key, geo, o.tint, o); if (o.occ) this.occ.push([x - r, y0, z - r, x + r, y1, z + r]); if (o.solid) this.solids.push([x - r, z - r, x + r, z + r, y1]); return this;
  }
  geo(geo, key, o = {}) { this._push(key, geo, o.tint, o); if (o.occBox) this.occ.push(o.occBox); if (o.solid) this.solids.push(o.solid); return this; }
  // a lamp: layer 'L' (on with the opening hours) or 'D' (daylight); dir = emission axis (downlights), pow = how focused
  light(x, y, z, o = {}) { this.lights.push({ p: V(x, y, z), c: o.c ? (Array.isArray(o.c) ? o.c : lin(o.c)) : [1, 0.92, 0.8], i: o.i ?? 3, r: o.r ?? 9, layer: o.layer || 'L', dir: o.dir ? V(...o.dir).normalize() : null, pow: o.pow ?? 1, soft: o.soft ?? 0.15 }); return this; }
  // a window seen from inside: daylight enters along `normal` (into the room) through the rectangle; nx x ny samples
  window(cx, cy, cz, w, h, normal, o = {}) {
    const n = V(...normal).normalize(); const t = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(-n.z, 0, n.x).normalize(); const nx = o.nx ?? Math.max(1, Math.round(w / 1.2)); const ny = o.ny ?? 2;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = ((i + 0.5) / nx - 0.5) * w; const b = ((j + 0.5) / ny - 0.5) * h;
      const p = V(cx, cy + b, cz).addScaledVector(t, a).addScaledVector(n, 0.08); this.lights.push({ p, c: o.c ? lin(o.c) : [0.78, 0.86, 1.0], i: (o.i ?? 2.2) / (nx * ny) * (w * h / 2), r: o.r ?? 11, layer: 'D', dir: n, pow: 1, soft: 0.3 }); }
    return this;
  }
  add(obj) { this.extra.push(obj); return this; }

  // ---------------- bake + meshes ----------------
  finish() {
    const t0 = performance.now(); const group = new THREE.Group(); group.name = 'places:' + this.id;
    const occ = this.occ; const lights = this.lights; const A = this.ambient;
    const o = V(); const dir = V(); const n = V(); const tmp = V();
    const hit = (ox, oy, oz, dx, dy, dz, maxT) => { // any occluder box hit on (0, maxT)?
      for (let k = 0; k < occ.length; k++) { const b = occ[k]; let t0 = 1e-4, t1 = maxT;
        let a = (b[0] - ox) / dx, c = (b[3] - ox) / dx; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue;
        a = (b[1] - oy) / dy; c = (b[4] - oy) / dy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue;
        a = (b[2] - oz) / dz; c = (b[5] - oz) / dz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue;
        return t0; }
      return -1;
    };
    // hemisphere directions (fixed, cosine-ish) for AO
    const HEMI = []; for (let i = 0; i < 12; i++) { const u = (i + 0.5) / 12; const phi = i * 2.39996; const r = Math.sqrt(u); HEMI.push([r * Math.cos(phi), Math.sqrt(1 - u), r * Math.sin(phi)]); }
    let verts = 0;
    for (const [key, P] of this.parts) {
      const N = P.pos.length / 3; verts += N; const bL = new Float32Array(N * 3); const bD = new Float32Array(N * 3);
      if (P.M.bake) for (let i = 0; i < N; i++) {
        n.set(P.nor[i * 3], P.nor[i * 3 + 1], P.nor[i * 3 + 2]); o.set(P.pos[i * 3], P.pos[i * 3 + 1], P.pos[i * 3 + 2]).addScaledVector(n, 0.03);
        // AO
        const up = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); const tx = V().crossVectors(up, n).normalize(); const ty = V().crossVectors(n, tx);
        let occl = 0; for (const h of HEMI) { dir.set(0, 0, 0).addScaledVector(tx, h[0]).addScaledVector(n, h[1]).addScaledVector(ty, h[2]);
          const t = hit(o.x, o.y, o.z, dir.x || 1e-9, dir.y || 1e-9, dir.z || 1e-9, 0.9); if (t >= 0) occl += 1 - t / 0.9 * 0.6; }
        const ao = Math.max(0.15, 1 - occl / HEMI.length * 1.15);
        let lr = A.L[0] * ao, lg = A.L[1] * ao, lb = A.L[2] * ao, dr = A.D[0] * ao, dg = A.D[1] * ao, db = A.D[2] * ao;
        for (const L of lights) {
          tmp.subVectors(L.p, o); const d2 = tmp.lengthSq(); if (d2 > L.r * L.r) continue; const d = Math.sqrt(d2); tmp.divideScalar(d);
          let ndl = n.dot(tmp); if (ndl <= 0) continue;
          let e = 1; if (L.dir) { e = -L.dir.dot(tmp); if (e <= 0) continue; e = Math.pow(e, L.pow); }
          const fall = Math.pow(Math.max(0, 1 - Math.pow(d / L.r, 4)), 2);
          let k = L.i * ndl * e * fall / (d2 + 0.3); if (k < 1e-4) continue;
          // shadow: 2 jittered samples on the lamp for a soft edge
          let vis = 0; for (let s = 0; s < 2; s++) { const jx = (s ? 1 : -1) * L.soft, jz = (s ? -1 : 1) * L.soft * 0.7; const px = L.p.x + jx - o.x, py = L.p.y - o.y, pz = L.p.z + jz - o.z; const dd = Math.hypot(px, py, pz);
            if (hit(o.x, o.y, o.z, px / dd || 1e-9, py / dd || 1e-9, pz / dd || 1e-9, dd - 0.05) < 0) vis += 0.5; }
          k *= vis; if (!k) continue;
          if (L.layer === 'L') { lr += L.c[0] * k; lg += L.c[1] * k; lb += L.c[2] * k; } else { dr += L.c[0] * k; dg += L.c[1] * k; db += L.c[2] * k; }
        }
        bL[i * 3] = lr; bL[i * 3 + 1] = lg; bL[i * 3 + 2] = lb; bD[i * 3] = dr; bD[i * 3 + 1] = dg; bD[i * 3 + 2] = db;
      } else { bL.fill(1); bD.fill(0); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2)); g.setAttribute('tint', new THREE.Float32BufferAttribute(P.tint, 3));
      g.setAttribute('bakeL', new THREE.BufferAttribute(bL, 3)); g.setAttribute('bakeD', new THREE.BufferAttribute(bD, 3)); g.setIndex(P.idx);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, P.M.material); mesh.name = `places:${this.id}:${key}`; mesh.receiveShadow = false; mesh.castShadow = false; mesh.matrixAutoUpdate = false;
      if (P.M.material.transparent) mesh.renderOrder = 3;
      group.add(mesh);
    }
    for (const x of this.extra) group.add(x);
    this.bakeMs = performance.now() - t0; this.verts = verts;
    return group;
  }
}

function dropFaces(geo, skip) { // BoxGeometry groups: 0 px, 1 nx, 2 py, 3 ny, 4 pz, 5 nz
  const names = ['px', 'nx', 'py', 'ny', 'pz', 'nz']; const idx = []; const src = geo.index;
  for (const gr of geo.groups) { if (skip[names[gr.materialIndex]]) continue; for (let i = gr.start; i < gr.start + gr.count; i++) idx.push(src.getX(i)); }
  geo.setIndex(idx); geo.clearGroups(); return geo;
}

// a small cube-map probe for an interior (people, loose props and metal surfaces reflect it)
export function interiorEnv(renderer, { wall = 0x6b5a48, floor = 0x2a2420, ceil = 0x8a8478, lamp = 0xffe2b0, lampI = 3, window = null, size = [14, 3.2, 14] } = {}) {
  const s = new THREE.Scene(); const [w, h, d] = size;
  const room = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(wall).multiplyScalar(0.35), side: THREE.BackSide })); room.position.y = h / 2; s.add(room);
  const pl = (cw, ch, color, x, y, z, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  pl(w, d, new THREE.Color(floor).multiplyScalar(0.4), 0, 0.01, 0, -Math.PI / 2);
  pl(w, d, new THREE.Color(ceil).multiplyScalar(0.35), 0, h - 0.01, 0, Math.PI / 2);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) pl(0.8, 0.8, new THREE.Color(lamp).multiplyScalar(lampI), i * w / 3.2, h - 0.02, j * d / 3.2, Math.PI / 2);
  if (window) pl(w * 0.7, h * 0.45, new THREE.Color(window).multiplyScalar(1.2), 0, h * 0.5, -d / 2 + 0.02);
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(s, 0.02); pm.dispose(); return rt;
}
