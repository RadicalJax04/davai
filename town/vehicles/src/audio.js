// Generated car sounds (WebAudio, no files): engine (two detuned saws + a sub through a low-pass, pitch = rpm),
// tyre squeal / slush hiss (filtered noise, level = slip), crash thump, horn (two squares), door clunk.
// One context shared with nothing else; master gain follows the 'vehicles.sound' setting (default on) and is ducked
// while the boss talks (player:talking). Headless checks run Chrome with --mute-audio.
let AC = null; let master = null; let noiseBuf = null;
function ctx() {
  if (AC) return AC; const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  AC = new C(); master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
  const resume = () => { if (AC.state === 'suspended') AC.resume().catch(() => {}); }; addEventListener('pointerdown', resume); addEventListener('keydown', resume);
  const n = AC.sampleRate * 1.5; noiseBuf = AC.createBuffer(1, n, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return AC;
}
export function setVolume(v) { if (ctx()) master.gain.setTargetAtTime(v, AC.currentTime, 0.1); }
function noise(dest) { const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(dest); s.start(); return s; }
function panner(pos) { const p = AC.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = 1.4; p.maxDistance = 120; if (pos) setPos(p, pos); p.connect(master); return p; }
function setPos(p, pos) { const t = AC.currentTime; p.positionX.setTargetAtTime(pos.x, t, 0.03); p.positionY.setTargetAtTime(pos.y ?? 0.8, t, 0.03); p.positionZ.setTargetAtTime(pos.z, t, 0.03); }
export function listener(cam) {
  if (!AC) return; const L = AC.listener; const p = cam.getWorldPosition(cam.userData._v || (cam.userData._v = cam.position.clone())); const f = cam.getWorldDirection(cam.userData._f || (cam.userData._f = cam.position.clone()));
  const t = AC.currentTime; if (L.positionX) { L.positionX.setTargetAtTime(p.x, t, 0.03); L.positionY.setTargetAtTime(p.y, t, 0.03); L.positionZ.setTargetAtTime(p.z, t, 0.03); L.forwardX.setTargetAtTime(f.x, t, 0.03); L.forwardY.setTargetAtTime(f.y, t, 0.03); L.forwardZ.setTargetAtTime(f.z, t, 0.03); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
}

// a car's engine + tyres (created when the engine runs, dropped when it stops / the car is far)
export function engineSound(kind = 'sedan') {
  if (!ctx()) return null; const out = panner(); const g = AC.createGain(); g.gain.value = 0; g.connect(out);
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2; lp.connect(g);
  const base = kind === 'van' ? 34 : kind === 'pickup' ? 38 : kind === 'suv' ? 42 : 46;
  const o1 = AC.createOscillator(); o1.type = 'sawtooth'; const o2 = AC.createOscillator(); o2.type = 'sawtooth'; const sub = AC.createOscillator(); sub.type = 'triangle';
  const g2 = AC.createGain(); g2.gain.value = 0.55; o1.connect(lp); o2.connect(g2).connect(lp); sub.connect(lp); o1.start(); o2.start(); sub.start();
  const tg = AC.createGain(); tg.gain.value = 0; tg.connect(out); const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6; bp.connect(tg); const ns = noise(bp);
  const hiss = AC.createGain(); hiss.gain.value = 0; hiss.connect(out); const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200; hp.connect(hiss); const ns2 = noise(hp);
  return {
    update(pos, rpm, slip, speed, on, near) {
      const t = AC.currentTime; setPos(out, pos); const f = base * (1 + rpm * 3.2);
      o1.frequency.setTargetAtTime(f, t, 0.05); o2.frequency.setTargetAtTime(f * 1.505, t, 0.05); sub.frequency.setTargetAtTime(f / 2, t, 0.05);
      lp.frequency.setTargetAtTime(180 + rpm * 900, t, 0.05); g.gain.setTargetAtTime(on ? (near ? 0.16 : 0.1) * (0.5 + rpm * 0.7) : 0, t, 0.08);
      bp.frequency.setTargetAtTime(900 + Math.abs(speed) * 25, t, 0.05); tg.gain.setTargetAtTime(Math.min(0.22, slip * 0.25) * Math.min(1, Math.abs(speed) / 3), t, 0.05);
      hiss.gain.setTargetAtTime(Math.min(0.05, Math.abs(speed) * 0.0025), t, 0.1);
    },
    stop() { const t = AC.currentTime; g.gain.setTargetAtTime(0, t, 0.05); tg.gain.setTargetAtTime(0, t, 0.05); hiss.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => { for (const n of [o1, o2, sub, ns, ns2]) try { n.stop(); } catch { /* */ } out.disconnect(); }, 300); },
  };
}
export function crash(pos, strength = 1) {
  if (!ctx()) return; const out = panner(pos); const g = AC.createGain(); const t = AC.currentTime; g.gain.setValueAtTime(Math.min(1, 0.25 + strength * 0.12), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6 + strength * 0.05); g.connect(out);
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600 + strength * 150; lp.connect(g); const s = noise(lp); setTimeout(() => { try { s.stop(); } catch { /* */ } }, 1200);
  const o = AC.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25); const og = AC.createGain(); og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og).connect(out); o.start(); o.stop(t + 0.35);
}
export function horn(pos, secs = 0.6) {
  if (!ctx()) return; const out = panner(pos); const g = AC.createGain(); const t = AC.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + secs); g.gain.linearRampToValueAtTime(0, t + secs + 0.05); g.connect(out);
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.connect(g);
  for (const f of [415, 494]) { const o = AC.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + secs + 0.1); }
}
export function clunk(pos) {
  if (!ctx()) return; const out = panner(pos); const t = AC.currentTime; const o = AC.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
  const g = AC.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g).connect(out); o.start(); o.stop(t + 0.2);
}
export function bell(pos, on) { // rail crossing bell (placeholder crossing only)
  if (!ctx()) return null; const out = panner(pos); const g = AC.createGain(); g.gain.value = 0; g.connect(out); const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = 1250; o.connect(g); o.start();
  let iv = setInterval(() => { if (!on.value) return; const t = AC.currentTime; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); }, 330);
  return { stop() { clearInterval(iv); iv = null; try { o.stop(); } catch { /* */ } } };
}
export const audioReady = () => !!AC;
