// Realism layer (from prototype B2), extended for the game:
//  1. baked GI with TWO lightmap layers per surface: L = the shop's lamps (switched with the clock), D = daylight (sky + sun
//     bounce, scaled with the sun). irradiance = L * uLmLamp + D * uLmDay.
//  2. a reflection / ambient probe captured from the lit shop (box-projected inside the building)
//  3. glTF loaders for people and the first-person arm
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { X0, X1, Z0, Z1 } from './shop.js';

export const BOX = { min: new THREE.Vector3(X0, -0.05, Z0), max: new THREE.Vector3(X1, 7.2, Z1), probe: new THREE.Vector3(0.5, 1.7, 2.4) };
export const LMU = { uLmLamp: { value: 1 }, uLmDay: { value: 1 } }; // live switches, shared by every lightmapped material
{
  const C = THREE.ShaderChunk; const v = (p) => `vec3(${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)})`;
  C.lights_fragment_maps = C.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '#ifndef USE_LIGHTMAP\n\t\tiblIrradiance += getIBLIrradiance( geometryNormal );\n\t\t#endif');
  C.lightmap_pars_fragment = C.lightmap_pars_fragment.replace('uniform float lightMapIntensity;', 'uniform float lightMapIntensity;\n\tuniform sampler2D lightMap2; uniform float lightMap2Intensity; uniform float uLmLamp; uniform float uLmDay;');
  C.lights_fragment_maps = C.lights_fragment_maps.replace('vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;',
    'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity * uLmLamp + texture2D( lightMap2, vLightMapUv ).rgb * lightMap2Intensity * uLmDay;');
  C.common = C.common.replace('#define PI 3.141592653589793', '#define PI 3.141592653589793\nvarying vec3 vBPWorld;');
  C.worldpos_vertex = C.worldpos_vertex + '\nvBPWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;';
  C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
    `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
     { vec3 bmin = ${v(BOX.min)}; vec3 bmax = ${v(BOX.max)}; vec3 wp = vBPWorld;
       if ( all( greaterThan( wp, bmin ) ) && all( lessThan( wp, bmax ) ) ) {
         vec3 d = normalize( reflectVec ); vec3 a = ( bmax - wp ) / d; vec3 b = ( bmin - wp ) / d; vec3 f = max( a, b );
         float t = min( min( f.x, f.y ), f.z ); reflectVec = wp + d * t - ${v(BOX.probe)};
       } }`);
}

const loader = new THREE.TextureLoader();
const load = (url) => new Promise((ok, no) => loader.load(url, ok, undefined, no));
function addLayer2(m, tex2, k2) {
  m.userData.lm2 = { value: tex2 }; m.userData.lm2k = { value: k2 };
  const prev = m.onBeforeCompile; const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(m, sh, r);
    sh.uniforms.lightMap2 = m.userData.lm2; sh.uniforms.lightMap2Intensity = m.userData.lm2k; sh.uniforms.uLmLamp = LMU.uLmLamp; sh.uniforms.uLmDay = LMU.uLmDay; };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|lm2';
}

// ---------- lightmaps: lm/lamps.webp + lm/day.webp (+ floor pair), lm/lm_uv.bin, lm/lm.json ----------
export const GAIN = Math.PI * 3.0; // Cycles "diffuse light" is E/pi; x3 calibrated in B2
export async function applyLightmaps(shop, floor, M, base = 'lm/') {
  const info = await (await fetch(base + 'lm.json')).json();
  const uv = new Float32Array(await (await fetch(base + 'lm_uv.bin')).arrayBuffer());
  const [lmL, lmD, flL, flD] = await Promise.all(['lamps.webp', 'day.webp', 'floor_lamps.webp', 'floor_day.webp'].map((f) => load(base + f)));
  for (const t of [lmL, lmD, flL, flD]) { t.colorSpace = THREE.SRGBColorSpace; t.channel = 1; t.anisotropy = 4; }
  for (const t of [flL, flD]) { t.flipY = false; t.needsUpdate = true; }
  let off = 0; let n = 0; const warn = []; const byName = new Map(shop.meshes.map((m) => [m.material.name, m]));
  for (const { name, count } of info.uv.meshes) {
    const mesh = byName.get(name); const a = uv.subarray(off, off + count * 2); off += count * 2;
    if (!mesh || mesh.geometry.attributes.position.count !== count) { warn.push(`${name}: ${count} vs ${mesh && mesh.geometry.attributes.position.count}`); continue; }
    mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(a, 2));
    const m = mesh.material; m.lightMap = lmL; m.lightMapIntensity = info.lamps.K * GAIN; addLayer2(m, lmD, info.day.K * GAIN); m.needsUpdate = true; n++;
  }
  if (warn.length) console.warn('lightmap mismatch (re-run tools/bake_all.sh):', warn.join(', '));
  const g = floor.geometry; const P = g.attributes.position; const u1 = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { u1[i * 2] = (P.getX(i) - X0) / (X1 - X0); u1[i * 2 + 1] = (P.getZ(i) - Z0) / (Z1 - Z0); }
  g.setAttribute('uv1', new THREE.BufferAttribute(u1, 2));
  M.floor.lightMap = flL; M.floor.lightMapIntensity = info.floor_lamps.K * GAIN; addLayer2(M.floor, flD, info.floor_day.K * GAIN); M.floor.needsUpdate = true;
  return { meshes: n, mismatched: warn.length, info };
}

// ---------- reflection / ambient probe from the real, lit shop ----------
let probeRT = null;
export function captureProbe(renderer, scene, hide = []) {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cam = new THREE.CubeCamera(0.05, 200, rt); cam.position.copy(BOX.probe); scene.add(cam);
  const env = scene.environment; scene.environment = null; const was = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
  cam.update(renderer, scene);
  hide.forEach((o, i) => (o.visible = was[i])); scene.remove(cam);
  const pm = new THREE.PMREMGenerator(renderer); const out = pm.fromCubemap(rt.texture); pm.dispose(); rt.dispose();
  if (probeRT) probeRT.dispose(); probeRT = out;
  scene.environment = out.texture; return out;
}

// ---------- glTF ----------
export const gltf = new GLTFLoader();
// first-person arm: depth squeezed into the front 4% of the depth range so it never sinks into walls
export function fpMaterial(o) {
  o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 10;
  const m = o.material; m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tgl_Position.z = ( gl_Position.z + gl_Position.w ) * 0.04 - gl_Position.w;'); };
  m.customProgramCacheKey = () => 'fparm';
}
export async function loadArm() {
  const g = await gltf.loadAsync('models/fp_arm.glb'); const root = g.scene; const parts = {};
  root.traverse((o) => { if (!o.isMesh) return; fpMaterial(o); parts[o.name] = o;
    if (o.name === 'bar' || o.material.name.toLowerCase().includes('ti')) o.material.envMapIntensity = 1.3;
    if (o.name === 'glove') { o.material.color.multiplyScalar(1.9); o.material.envMapIntensity = 1.4; } });
  return { root, parts };
}
