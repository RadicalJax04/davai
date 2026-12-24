// Weather + atmosphere: a daily January weather plan from the game date (snow / overcast / clear; the seed's snow nights
// are honoured), a cloud dome over the core sky, fog that matches the sky, falling snow around the camera, chimney smoke,
// the outdoor reflection/ambient probe (PMREM of the same sky the core draws), and the overcast dimming of the core sun.
import * as THREE from 'three';
import { makeSky, SUNU } from '../../core/look.js';
import { rnd, srand } from './textures.js';

const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
export const WU = { uCloud: { value: 0.5 }, uTime: { value: 0 }, uNight: { value: 0 }, uDay: SUNU.uDay, uSunDir: SUNU.uSunDir };

const CLOUD_FRAG = `uniform float uCloud; uniform float uTime; uniform float uNight; uniform float uDay; uniform vec3 uSunDir; varying vec3 vD;
  float h2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float n2(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
  vec4 clouds(vec3 d) {
    float up = max(d.y, 0.0); vec2 p = d.xz / (up + 0.12) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
    float f = fbm(p); float cov = smoothstep(1.0 - uCloud * 1.05, 1.25 - uCloud * 0.9, f + uCloud * 0.35);
    float a = clamp(cov * smoothstep(-0.25, 0.06, d.y) + smoothstep(0.55, 1.0, uCloud) * 0.85, 0.0, 1.0);
    float sun = pow(max(dot(d, uSunDir), 0.0), 4.0) * smoothstep(-0.1, 0.1, uSunDir.y);
    float low = 1.0 - smoothstep(0.02, 0.35, uSunDir.y);
    vec3 dayC = mix(vec3(0.60, 0.63, 0.68), vec3(0.78, 0.66, 0.58), low * 0.6) * (0.78 + 0.22 * f) + vec3(0.35, 0.26, 0.18) * sun * (1.0 - uCloud * 0.6);
    vec3 nightC = vec3(0.055, 0.042, 0.034) * (0.8 + 0.4 * f); // sky-glow from the town on the cloud base
    vec3 c = mix(nightC, dayC, uDay) * (0.85 + 0.15 * (1.0 - d.y));
    return vec4(c, a);
  }`;
export function cloudDome() {
  const m = new THREE.ShaderMaterial({ uniforms: WU, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${CLOUD_FRAG} void main() { vec4 c = clouds(normalize(vD)); gl_FragColor = vec4(c.rgb * 1.3, c.a); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 16), m); s.frustumCulled = false; s.renderOrder = -0.5; s.name = 'town:clouds'; return s;
}

// ---------------- daily plan ----------------
export function dayPlan(date, seedWeather = []) {
  const r = hash('wx' + date); const r2 = hash('wy' + date); const r3 = hash('wz' + date);
  let kind = r < 0.38 ? 'snow' : r < 0.78 ? 'overcast' : 'clear'; let start = Math.floor(r2 * 20); let dur = 3 + Math.floor(r3 * 8); let peak = 0.35 + r3 * 0.6;
  const next = new Date(Date.parse(date + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
  if (seedWeather.some((w) => w.date === date)) { kind = 'snow'; start = 0; dur = 9; peak = 0.95; }       // the seed's snow night (ends in the morning)
  if (seedWeather.some((w) => w.date === next)) { kind = 'snow'; start = 21; dur = 3; peak = 0.85; }      // ... and its evening start
  return { date, kind, start, dur, peak, cloud: kind === 'clear' ? 0.12 + r3 * 0.2 : kind === 'overcast' ? 0.78 + r2 * 0.15 : 0.95 };
}
export function weatherAt(plan, minuteOfDay) {
  const h = minuteOfDay / 60; let snow = 0;
  if (plan.kind === 'snow') { const a = plan.start; const b = plan.start + plan.dur; const ramp = (x) => Math.min(1, Math.max(0, x));
    snow = plan.peak * ramp((h - a) / 0.8) * ramp((b - h) / 0.8); if (h > b + 0.5 || h < a - 0.5) snow = Math.max(snow, 0.04); }
  else if (plan.kind === 'overcast') snow = hash(plan.date + Math.floor(h)) < 0.25 ? 0.06 : 0;
  return { snow, cloud: snow > 0.2 ? Math.max(plan.cloud, 0.95) : plan.cloud };
}

// ---------------- falling snow around the camera ----------------
export function snowfall(n = 9000) {
  srand(5); const P = new Float32Array(n * 3); const A = new Float32Array(n);
  for (let i = 0; i < n; i++) { P[i * 3] = rnd() * 80; P[i * 3 + 1] = rnd() * 32; P[i * 3 + 2] = rnd() * 80; A[i] = rnd(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aR', new THREE.BufferAttribute(A, 1));
  const U = { uTime: WU.uTime, uCam: { value: new THREE.Vector3() }, uLight: { value: 1 }, uHole: { value: new THREE.Vector4(-12.8, -9.3, 12.8, 9.3) }, uHole2: { value: new THREE.Vector4(0, 0, 0, 0) }, uWind: { value: new THREE.Vector2(1.2, 0.5) }, uG: { value: -0.15 } };
  const m = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U }, transparent: true, depthWrite: false, fog: true,
    vertexShader: `attribute float aR; uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; uniform float uG; varying float vA; varying vec3 vW;
      #include <common>
      #include <fog_pars_vertex>
      void main() { vec3 p = position; float t = uTime;
        float fall = 0.9 + 0.7 * aR; p.y = mod(p.y - t * fall, 32.0);
        p.x += uWind.x * t * (0.8 + 0.4 * aR) + sin(t * (0.6 + aR) + aR * 40.0) * 0.5; p.z += uWind.y * t * (0.8 + 0.4 * aR) + cos(t * (0.5 + aR) + aR * 17.0) * 0.5;
        vec3 w = vec3(uCam.x + mod(p.x - uCam.x + 40.0, 80.0) - 40.0, uG + p.y + max(0.0, uCam.y - 14.0), uCam.z + mod(p.z - uCam.z + 40.0, 80.0) - 40.0); vW = w;
        vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp((0.035 + 0.03 * aR) * 900.0 / -mvPosition.z, 1.0, 9.0); vA = smoothstep(0.3, 2.0, -mvPosition.z) * (1.0 - smoothstep(30.0, 40.0, -mvPosition.z));
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uLight; uniform vec4 uHole; uniform vec4 uHole2; varying float vA; varying vec3 vW;
      #include <common>
      #include <fog_pars_fragment>
      void main() { if (vW.x > uHole.x && vW.x < uHole.z && vW.z > uHole.y && vW.z < uHole.w && vW.y < 7.6) discard;
        if (vW.x > uHole2.x && vW.x < uHole2.z && vW.z > uHole2.y && vW.z < uHole2.w) discard;
        vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.2, length(c)) * vA * 0.85; if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.92, 0.94, 0.97) * uLight, a);
        #include <fog_fragment>
      }` });
  const pts = new THREE.Points(geo, m); pts.frustumCulled = false; pts.name = 'town:snowfall'; pts.renderOrder = 5; return { pts, U, n };
}

// ---------------- chimney smoke ----------------
export function chimneySmoke(tops) {
  const per = 14; const n = tops.length * per; const P = new Float32Array(n * 3); const A = new Float32Array(n); srand(8);
  tops.forEach((t, i) => { for (let k = 0; k < per; k++) { const j = i * per + k; P[j * 3] = t.x; P[j * 3 + 1] = t.y; P[j * 3 + 2] = t.z; A[j] = (k + rnd() * 0.5) / per; } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aP', new THREE.BufferAttribute(A, 1));
  const U = { uTime: WU.uTime, uLight: { value: 1 }, uWind: { value: new THREE.Vector2(1.0, 0.4) } };
  const m = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U }, transparent: true, depthWrite: false, fog: true,
    vertexShader: `attribute float aP; uniform float uTime; uniform vec2 uWind; varying float vL;
      #include <common>
      #include <fog_pars_vertex>
      void main() { float life = fract(uTime * 0.07 + aP); vL = life; vec3 p = position + vec3(uWind.x * life * 7.0 + sin(uTime * 0.6 + aP * 30.0) * 0.3 * life, life * 6.0, uWind.y * life * 7.0);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = clamp((0.5 + life * 2.6) * 700.0 / -mvPosition.z, 1.0, 90.0);
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uLight; varying float vL;
      #include <common>
      #include <fog_pars_fragment>
      void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.05, length(c)) * (1.0 - vL) * smoothstep(0.0, 0.08, vL) * 0.26; if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.78, 0.78, 0.8) * uLight, a);
        #include <fog_fragment>
      }` });
  const pts = new THREE.Points(geo, m); pts.frustumCulled = false; pts.name = 'town:smoke'; pts.renderOrder = 4; return { pts, U };
}

// ---------------- outdoor probe: PMREM of the core sky + our clouds ----------------
export class SkyProbe {
  constructor(renderer) { this.renderer = renderer; this.scene = new THREE.Scene(); makeSky(this.scene); this.scene.add(cloudDome()); this.pm = new THREE.PMREMGenerator(renderer); this.rt = null; this.last = { day: -1, cloud: -1 }; this.texture = null; this.listeners = []; }
  refresh(force = false) {
    const day = SUNU.uDay.value; const cloud = WU.uCloud.value; if (!force && Math.abs(day - this.last.day) < 0.03 && Math.abs(cloud - this.last.cloud) < 0.06) return false;
    this.last = { day, cloud }; const rt = this.pm.fromScene(this.scene, 0, 0.1, 400); const old = this.rt; this.rt = rt; this.texture = rt.texture; for (const f of this.listeners) f(rt.texture); if (old) old.dispose(); return true;
  }
}
// JS copy of the core sky's horizon colour (look.js SKY_GLSL at h = 0, away from the sun), blended with the clouds
export function fogColour(out, sunY, day, cloud) {
  const low = 1 - THREE.MathUtils.smoothstep(sunY, 0.05, 0.5);
  const dayHor = new THREE.Color(0.70 + (0.95 - 0.70) * low * 0.45, 0.74 + (0.62 - 0.74) * low * 0.45, 0.78 + (0.40 - 0.78) * low * 0.45);
  const hor = new THREE.Color(0.02, 0.025, 0.04).lerp(dayHor, day);
  const cl = new THREE.Color(0.055, 0.042, 0.034).lerp(new THREE.Color(0.60, 0.63, 0.68).lerp(new THREE.Color(0.78, 0.66, 0.58), low * 0.6), day);
  return out.copy(hor).lerp(cl, Math.min(1, cloud * 1.05)).multiplyScalar(0.95);
}
