// Prototype B - "Moody cinematic late afternoon".
// The look: one low warm sun raking in through the clerestory windows and the open dock door, real light shafts
// (ray-marched through the sun's shadow map at quarter resolution), dust that only glows where the sun is,
// cool interior bounce, ACES filmic tone mapping, gentle bloom, a vignette and a little grain.
// Post pipeline and texture prep are adapted from Wick-Dev/openworld/public/look.js (copied, not shared).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

// direction TOWARD the sun: low, from the south-west, so it rakes across the floor
export const SUN_DIR = new THREE.Vector3(-0.80, 0.36, 0.50).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.66, 0.38);
// shared, live sun uniforms (driven by the game clock): direction toward the sun, shaft colour, daylight 0..1
export const SUNU = { uSunDir: { value: SUN_DIR.clone() }, uSunCol: { value: SUN_COLOR.clone() }, uDay: { value: 1 } };
export const BOUNCE_COLOR = new THREE.Color(0.52, 0.62, 0.78);
const v3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
const c3 = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;

// ---------------- textures ----------------
const loader = new THREE.TextureLoader();
const cache = {};
function tex(path, srgb) {
  const k = path + srgb; if (cache[k]) return cache[k];
  const t = loader.load(path); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return (cache[k] = t);
}
export function scan(name) { return { map: tex(`tex/${name}_a.webp`, true), normalMap: tex(`tex/${name}_n.webp`, false), roughnessMap: tex(`tex/${name}_r.webp`, false) }; }
export function canvasTex(c, srgb = true) { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// ---------------- materials ----------------
// every material is used with vertex colours (part colour x baked contact AO); "wuv" = metres per texture repeat for
// world-space box mapping done when the parts are merged
export function makeMaterials() {
  const M = {};
  const std = (name, o, wuv = 0) => { const { metal = 0, ...rest } = o; const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: metal, ...rest }); m.userData.wuv = wuv; m.name = name; M[name] = m; return m; };
  const floor = scan('floor'); const block = scan('block'); const tin = scan('tin'); const shutter = scan('shutter'); const ply = scan('ply');
  const asphalt = scan('asphalt'); const plate = scan('plate'); const paint = scan('paint'); const cwall = scan('cwall');
  std('block', { ...block, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8) }, 2.4);
  std('tin', { ...tin, roughness: 1, metalness: 0.25, metalnessMap: tin.roughnessMap, normalScale: new THREE.Vector2(1.2, 1.2) }, 2.0);
  std('shutter', { ...shutter, roughness: 1, metalness: 0.5 }, 1.6);
  std('ply', { ...ply, roughness: 1 }, 1.2);
  std('asphalt', { ...asphalt, roughness: 1 }, 4);
  std('plate', { ...plate, roughness: 1, metalness: 0.8, metalnessMap: plate.roughnessMap }, 1.0);
  std('cwall', { ...cwall, roughness: 1 }, 3);
  // machine paint: worn enamel - the painted-concrete scan gives soft chips and grime, tinted by the part colour
  std('paint', { roughnessMap: paint.roughnessMap, normalMap: paint.normalMap, normalScale: new THREE.Vector2(0.12, 0.12), roughness: 0.75 }, 1.6);
  std('paintDark', { roughnessMap: paint.roughnessMap, normalMap: paint.normalMap, normalScale: new THREE.Vector2(0.18, 0.18), roughness: 0.85 }, 1.4);
  std('steel', { roughness: 0.38, metal: 1 });
  std('ti', { roughness: 0.3, metal: 0.72 });
  std('chrome', { roughness: 0.14, metal: 1 });
  std('rubber', { roughness: 0.88 });
  std('plastic', { roughness: 0.42 });
  std('matte', { roughness: 0.85 });
  std('cardboard', { roughness: 0.92, map: ply.map, normalMap: ply.normalMap, normalScale: new THREE.Vector2(0.2, 0.2) }, 3.0);
  std('granite', { roughness: 0.22, map: canvasTex(graniteCanvas()) }, 0.6);
  std('cloth', { roughness: 0.9 });
  std('skin', { roughness: 0.55 });
  std('glow', { roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 1 }); // emissive colour comes from the vertex colour (see below)
  M.glow.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * 4.0;'); };
  M.glow.customProgramCacheKey = () => 'glowvc';
  // B3: ceiling fixtures (separate so the lamps can be switched with the clock), wire mesh (cages), dormant grass
  std('lamp', { roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 1 });
  M.lamp.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * 4.0;'); };
  M.lamp.customProgramCacheKey = () => 'lampvc';
  std('grass', { roughness: 1 });
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#fff'; x.lineWidth = 3; for (let i = 0; i <= 64; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(64, i); x.stroke(); }
    std('wire', { roughness: 0.5, metal: 0.7, alphaMap: canvasTex(c, false), alphaTest: 0.5, side: THREE.DoubleSide }, 0.1); }
  else std('wire', { roughness: 0.5 });
  M.wire.userData.noShadow = false;
  std('screen', { roughness: 0.25, emissive: 0xffffff, emissiveIntensity: 1.6 });
  M.screen.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;'); };
  M.screen.customProgramCacheKey = () => 'screenvc';
  M.glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide });
  M.glass.name = 'glass';
  { // B2: fingerprints, wipe streaks and dust on the glass (alpha + roughness), one smudge sheet per pane
    const S = 512; const mk = (base) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, S, S); return [c, x]; };
    const [ca, xa] = mk('rgb(150,150,150)'); const [cr, xr] = mk('rgb(26,26,26)'); let sd = 31; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const blot = (x, y, rad, a) => { for (const [cx, v] of [[xa, 255], [xr, 170]]) { const g = cx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); cx.fillStyle = g; cx.fillRect(x - rad, y - rad, rad * 2, rad * 2); } };
    for (let i = 0; i < 26; i++) { const x = S * (0.25 + 0.5 * r()); const y = S * (0.45 + 0.5 * r()); for (let k = 0; k < 4; k++) blot(x + k * 9 + r() * 4, y - k * 3 + r() * 4, 6 + r() * 5, 0.35); } // finger marks, low and central
    for (let i = 0; i < 14; i++) { const y = S * r(); for (const cx of [xa, xr]) { cx.globalAlpha = 0.12; cx.fillStyle = cx === xa ? '#fff' : '#999'; cx.beginPath(); cx.ellipse(S / 2, y, S * 0.45, 6 + r() * 14, (r() - 0.5) * 0.3, 0, 7); cx.fill(); cx.globalAlpha = 1; } } // wipe streaks
    xa.fillStyle = 'rgba(255,255,255,0.25)'; xa.fillRect(0, S * 0.94, S, S * 0.06); xr.fillStyle = 'rgba(200,200,200,0.4)'; xr.fillRect(0, S * 0.94, S, S * 0.06); // dust along the bottom edge
    const ta = canvasTex(ca, false); const tr = canvasTex(cr, false); ta.flipY = tr.flipY = true;
    M.glass.alphaMap = ta; M.glass.opacity = 0.2; M.glass.roughnessMap = tr; M.glass.roughness = 1.0; M.glass.envMapIntensity = 1.6;
  }
  M.glassDirty = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.25, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  M.glassDirty.name = 'glassDirty';
  for (const k of ['glass', 'glassDirty']) M[k].userData.noShadow = true;
  // B2: break up the tiling of every scanned surface - low-frequency world-space variation in albedo and roughness
  for (const k of ['block', 'tin', 'shutter', 'ply', 'plate', 'cwall', 'paint', 'paintDark', 'cardboard', 'grass']) macroVariation(M[k], k === 'paint' ? 0.10 : 0.22);
  M.floor = floorMaterial(floor);
  // B2: exterior copies (not lightmapped - the far yard would waste lightmap space)
  for (const k of ['asphalt', 'cwall', 'steel', 'glassDirty', 'tin', 'ply', 'paint', 'rubber', 'chrome', 'grass']) { const c = M[k].clone(); c.name = k + 'Far'; M[k + 'Far'] = c; }
  return M;
}

const NOISE_GLSL = `float mvH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float mvN(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(mvH(i), mvH(i + vec3(1,0,0)), f.x), mix(mvH(i + vec3(0,1,0)), mvH(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(mvH(i + vec3(0,0,1)), mvH(i + vec3(1,0,1)), f.x), mix(mvH(i + vec3(0,1,1)), mvH(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float macroN(vec3 p) { return mvN(p * 0.35) * 0.55 + mvN(p * 1.3) * 0.3 + mvN(p * 4.1) * 0.15; }`;
export { NOISE_GLSL };
function macroVariation(m, amt) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE_GLSL + '\nfloat gMacro;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        gMacro = macroN(vBPWorld); diffuseColor.rgb *= 1.0 + (gMacro - 0.5) * ${(amt * 2).toFixed(3)};`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (1.0 + (0.5 - gMacro) * ${amt.toFixed(3)}), 0.04, 1.0);`);
  };
  m.customProgramCacheKey = () => 'macro' + amt;
}

function graniteCanvas() {
  const S = 512; const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, S, S); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) { const v = 90 + r() * 165; x.fillStyle = `rgb(${v},${v},${v})`; x.globalAlpha = 0.5; x.fillRect(r() * S, r() * S, 1 + r() * 2.5, 1 + r() * 2.5); }
  x.globalAlpha = 1; return c;
}

// ---------------- floor: scanned worn concrete + a painted-layout canvas + a grime/oil/AO canvas ----------------
export const FLOOR = { x0: -12.5, z0: -9, w: 25, d: 18, ppm: 80 };
export function floorCanvases() {
  const W = FLOOR.w * FLOOR.ppm; const H = FLOOR.d * FLOOR.ppm;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  return { paint: mk(), grime: mk() };
}
function floorMaterial(T) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, ...T, roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9) });
  m.userData.uPaint = { value: null }; m.userData.uGrime = { value: null };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = m.userData.uPaint; sh.uniforms.uGrime = m.userData.uGrime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D uPaint; uniform sampler2D uGrime; vec4 gFloor;\n' + NOISE_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 luv = vec2((vWP.x - (${FLOOR.x0.toFixed(2)})) / ${FLOOR.w.toFixed(2)}, (vWP.z - (${FLOOR.z0.toFixed(2)})) / ${FLOOR.d.toFixed(2)});
        vec4 pnt = texture2D(uPaint, luv); gFloor = texture2D(uGrime, luv);
        float bl = dot(diffuseColor.rgb, vec3(0.3333)) / 0.19;
        diffuseColor.rgb = mix(diffuseColor.rgb, pnt.rgb * clamp(0.72 + 0.32 * bl, 0.55, 1.15), pnt.a);
        diffuseColor.rgb *= (1.0 - gFloor.r * 0.72) * mix(1.0, gFloor.b, 0.3);
        float fm = macroN(vWP * 0.8); diffuseColor.rgb *= 0.86 + fm * 0.28;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.62, pnt.a * 0.8);
        roughnessFactor = mix(roughnessFactor, 0.16, gFloor.g);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.55, smoothstep(0.45, 0.75, fm)); // sealed, trafficked patches go glossier`);
  };
  m.customProgramCacheKey = () => 'shopfloor';
  m.name = 'floor';
  return m;
}

// ---------------- sky (what you see out of the door and the high windows) ----------------
const SKY_GLSL = `
  uniform vec3 uSunDir; uniform float uDay;
  vec3 sky(vec3 d) {
    float h = d.y; vec3 s = uSunDir;
    float lowSun = 1.0 - smoothstep(0.05, 0.5, s.y);
    vec3 zen = mix(vec3(0.010, 0.014, 0.03), mix(vec3(0.22, 0.34, 0.58), vec3(0.16, 0.24, 0.42), lowSun), uDay);
    vec3 hor = mix(vec3(0.02, 0.025, 0.04), mix(vec3(0.70, 0.74, 0.78), vec3(0.95, 0.62, 0.40), lowSun), uDay);
    vec3 low = mix(vec3(0.01, 0.01, 0.012), vec3(0.42, 0.33, 0.30), uDay);
    vec3 c = mix(hor, zen, smoothstep(0.0, 0.55, h));
    c = mix(low, c, smoothstep(-0.12, 0.02, h));
    float sd = max(dot(d, s), 0.0);
    float up = smoothstep(-0.08, 0.02, s.y);
    c += vec3(1.0, 0.55, 0.25) * (pow(sd, 6.0) * 0.9 + pow(sd, 60.0) * 1.6) * up;
    c += vec3(1.0, 0.85, 0.6) * smoothstep(0.9993, 0.9997, sd) * 40.0 * up;
    float st = step(0.9985, fract(sin(dot(floor(d * 420.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453));
    c += vec3(0.7, 0.75, 0.9) * st * (1.0 - uDay) * smoothstep(0.05, 0.3, h) * 0.6;
    return c;
  }`;
export function makeSky(scene) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSunDir: SUNU.uSunDir, uDay: SUNU.uDay },
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; ${SKY_GLSL} void main() { gl_FragColor = vec4(sky(normalize(vD)) * 1.6, 1.0); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), m); s.frustumCulled = false; s.renderOrder = -1; scene.add(s); return s;
}

// reflections + ambient: a small stand-in room (warm sun patch, cool walls, bright door) baked once into a PMREM
export function makeEnvironment(renderer, scene) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 8, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.10, 0.115, 0.14), side: THREE.BackSide })); room.position.y = 4; env.add(room);
  const add = (w, h, color, x, y, z, ry = 0, rx = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); env.add(p); };
  add(30, 20, new THREE.Color(0.07, 0.065, 0.06), 0, 0.01, 0, 0, -Math.PI / 2);         // floor
  add(6, 4, new THREE.Color(1.6, 1.0, 0.6), 4, 0.02, 3, 0, -Math.PI / 2);               // sun patch on the floor
  add(4, 4.3, new THREE.Color(2.2, 1.4, 0.85), -14.9, 2.2, -2, Math.PI / 2);           // dock door
  add(24, 1.2, new THREE.Color(1.2, 0.9, 0.7), 0, 5.4, 9.9);                            // clerestory band
  for (let i = -2; i <= 2; i++) add(0.6, 0.6, new THREE.Color(1.4, 1.35, 1.25), i * 5, 7.9, 0, 0, Math.PI / 2); // ceiling lamps
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(env, 0.03); pm.dispose();
  scene.environment = rt.texture; scene.environmentIntensity = 0.55;
}

// ---------------- dust: points drifting in the air, bright only where the sun's shadow map says "lit" ----------------
export function makeDust(scene, sun, bounds, n = 2600) {
  const geo = new THREE.BufferGeometry(); const p = new Float32Array(n * 3); const sd = new Float32Array(n);
  let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { p.set([bounds.x0 + r() * (bounds.x1 - bounds.x0), 0.2 + r() * 5.6, bounds.z0 + r() * (bounds.z1 - bounds.z0)], i * 3); sd[i] = r() * 100; }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const U = { uTime: { value: 0 }, uScale: { value: innerHeight / 2 }, uShadow: { value: null }, uSM: { value: new THREE.Matrix4() } };
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `#include <packing>
      attribute float seed; uniform float uTime; uniform float uScale; uniform sampler2D uShadow; uniform mat4 uSM; varying float vA;
      void main() {
        vec3 q = position;
        q.x += sin(uTime * 0.11 + seed) * 0.6 + uTime * 0.035; q.y += sin(uTime * 0.07 + seed * 1.7) * 0.4; q.z += cos(uTime * 0.09 + seed * 2.3) * 0.6;
        q.x = ${(-12.4).toFixed(1)} + mod(q.x + 12.4, 24.8);
        vec4 sc = uSM * vec4(q, 1.0); sc.xyz /= sc.w;
        float lit = 0.0;
        if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0) lit = step(sc.z - 0.002, unpackRGBAToDepth(texture2D(uShadow, sc.xy)));
        vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv;
        float tw = 0.6 + 0.4 * sin(uTime * (0.8 + fract(seed) * 1.6) + seed * 6.0);
        vA = (0.025 + lit * 0.95) * tw * smoothstep(0.3, 1.2, -mv.z) * (1.0 - smoothstep(12.0, 20.0, -mv.z));
        gl_PointSize = (0.9 + fract(seed * 3.7) * 1.6) * 0.012 * uScale / -mv.z * 2.0;
      }`,
    fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; float a = smoothstep(0.5, 0.0, r);
      gl_FragColor = vec4(vec3(1.0, 0.78, 0.52) * 2.2 * a * vA, 1.0); }` });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  addEventListener('resize', () => { U.uScale.value = innerHeight / 2; });
  return (t) => { U.uTime.value = t; if (sun.shadow.map) { U.uShadow.value = sun.shadow.map.texture; U.uSM.value.copy(sun.shadow.matrix); } };
}

// ---------------- post ----------------
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// light shafts: march the view ray through the sun's shadow map (quarter res), blur, add back in linear HDR
class ShaftPass extends Pass {
  constructor(camera, sun, w, h, inside) {
    super(); this.camera = camera; this.sun = sun; this.div = 4;
    const mk = () => new THREE.WebGLRenderTarget(Math.max(1, w / this.div), Math.max(1, h / this.div), { type: THREE.HalfFloatType, depthBuffer: false });
    this.rtA = mk(); this.rtB = mk();
    this.march = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: null }, uShadow: { value: null }, uSM: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uTime: { value: 0 }, uStr: { value: 1 }, uSunDir: SUNU.uSunDir, uSunCol: SUNU.uSunCol, uNear: { value: camera.near }, uFar: { value: camera.far } },
      vertexShader: VS,
      fragmentShader: `#include <packing>
        uniform vec3 uSunDir; uniform vec3 uSunCol; uniform sampler2D tDepth; uniform sampler2D uShadow; uniform mat4 uSM; uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform float uTime; uniform float uStr; uniform float uNear; uniform float uFar; varying vec2 vUv;
        float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float vn(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main() {
          float d = texture2D(tDepth, vUv).x;
          vec4 ndc = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec4 vp = uInvProj * ndc; vp /= vp.w;
          vec3 wp = (uCamWorld * vp).xyz; vec3 ro = uCamWorld[3].xyz; vec3 rd = wp - ro; float L = length(rd); rd /= L; L = min(L, 30.0);
          const int N = 40; float st = L / float(N);
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float acc = 0.0; float amb = 0.0;
          for (int i = 0; i < N; i++) {
            vec3 p = ro + rd * (st * (float(i) + j));
            vec4 sc = uSM * vec4(p, 1.0); sc.xyz /= sc.w;
            float lit = 1.0;
            if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) lit = step(sc.z - 0.0015, unpackRGBAToDepth(texture2D(uShadow, sc.xy)));
            float inside = ${inside};
            float n = vn(p * vec3(0.55, 0.9, 0.55) + vec3(uTime * 0.05, -uTime * 0.02, uTime * 0.03));
            float dens = mix(0.05, 1.0, inside) * (0.35 + 0.9 * n * n) * (1.0 - smoothstep(3.0, 7.5, p.y) * 0.5);
            acc += lit * dens * st; amb += dens * st * inside;
          }
          float mu = dot(rd, uSunDir);
          float g = 0.55; float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / 12.566;
          vec3 col = uSunCol * acc * (hg * 2.6 + 0.05) + ${c3(BOUNCE_COLOR)} * amb * 0.0035;
          gl_FragColor = vec4(col * uStr * 0.8, 1.0);
        }` }));
    this.blur = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: VS,
      fragmentShader: `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv; void main() {
        vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
        c += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.316;
        c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0); }` }));
    this.add = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tRays: { value: null } }, vertexShader: VS,
      fragmentShader: 'uniform sampler2D tDiffuse; uniform sampler2D tRays; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); c.rgb = min(c.rgb, vec3(64.0)); if (any(isnan(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(c.rgb + texture2D(tRays, vUv).rgb, 1.0); }' }));
  }
  setSize(W, H) { this.rtA.setSize(Math.max(1, W / this.div), Math.max(1, H / this.div)); this.rtB.setSize(Math.max(1, W / this.div), Math.max(1, H / this.div)); }
  render(r, writeBuffer, readBuffer) {
    const u = this.march.material.uniforms; const cam = this.camera;
    u.tDepth.value = this.depthTex || readBuffer.depthTexture; u.uInvProj.value.copy(cam.projectionMatrixInverse); u.uCamWorld.value.copy(cam.matrixWorld);
    if (this.sun.shadow.map) { u.uShadow.value = this.sun.shadow.map.texture; u.uSM.value.copy(this.sun.shadow.matrix); }
    u.uTime.value = performance.now() / 1000;
    r.setRenderTarget(this.rtA); this.march.render(r);
    const b = this.blur.material.uniforms;
    b.tSrc.value = this.rtA.texture; b.uDir.value.set(1 / this.rtA.width, 0); r.setRenderTarget(this.rtB); this.blur.render(r);
    b.tSrc.value = this.rtB.texture; b.uDir.value.set(0, 1 / this.rtA.height); r.setRenderTarget(this.rtA); this.blur.render(r);
    const a = this.add.material.uniforms; a.tDiffuse.value = readBuffer.texture; a.tRays.value = this.rtA.texture;
    r.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.add.render(r);
  }
}

// grade (after tone mapping, in display space): warm highlights / cool shadows, vignette, fine grain
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.32 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform vec2 uRes; varying vec2 vUv;
    float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c += mix(vec3(-0.012, 0.0, 0.022), vec3(0.018, 0.006, -0.016), smoothstep(0.15, 0.7, l)); // split tone: teal shadows, amber highlights
      c = mix(vec3(l), c, 1.06);
      vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
      // a whisper of lateral chromatic aberration toward the frame edges (lens realism, ~1 px at the corners)
      vec2 ca = normalize(vUv - 0.5 + 1e-5) * dot(q, q) * 2.4 / uRes; c.r = mix(c.r, texture2D(tDiffuse, vUv + ca).r, 0.85); c.b = mix(c.b, texture2D(tDiffuse, vUv - ca).b, 0.85);
      c *= 1.0 - uVig * smoothstep(0.35, 1.05, length(q));
      c += (h12(gl_FragCoord.xy + fract(uTime) * 917.0) - 0.5) * 0.022;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }` };

export function makePost(renderer, scene, camera, sun, inside, Q = new URLSearchParams()) {
  const w = innerWidth; const h = innerHeight; const pr = renderer.getPixelRatio();
  const msaa = Q.has('msaa') ? +Q.get('msaa') : 4;
  const target = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: msaa });
  target.depthTexture = new THREE.DepthTexture(w * pr, h * pr, THREE.UnsignedIntType);
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null;
  if (Q.has('gtao')) { gtao = new GTAOPass(scene, camera, w * pr, h * pr); gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 12 }); gtao.blendIntensity = 0.6; composer.addPass(gtao); }
  const shafts = new ShaftPass(camera, sun, w * pr, h * pr, inside); composer.addPass(shafts); shafts.depthTex = target.depthTexture;
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.32, 0.65, 1.6); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader); composer.addPass(grade);
  grade.uniforms.uRes.value.set(w * pr, h * pr);
  let smaa = null; if (Q.has('smaa')) { smaa = new SMAAPass(w * pr, h * pr); composer.addPass(smaa); }
  return {
    composer, shafts, bloom, grade,
    render(t) { grade.uniforms.uTime.value = t; composer.render(); },
    gtao, smaa,
    setSize(W, H) { composer.setSize(W, H); bloom.resolution.set(W / 2, H / 2); grade.uniforms.uRes.value.set(W, H); },
  };
}
