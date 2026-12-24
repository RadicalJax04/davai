// Two old Soviet radios, one in the flat and one by the bench in the yard. They play the same live station through one <audio> element.
import * as THREE from 'three';
export const STATIONS = [
  { ru: 'НАШЕ Радио', en: 'Russian rock', url: 'https://nashe1.hostingradio.ru/nashe-128.mp3' },
  { ru: 'Ретро FM', en: 'hits of the 70s, 80s and 90s', url: 'https://retro.hostingradio.ru:8043/retro128' },
  { ru: 'Советская эстрада', en: 'Soviet pop', url: 'https://evcast.mediacp.eu:2070/stream' },
  { ru: 'Радио Шансон', en: 'chanson', url: 'https://chanson.hostingradio.ru:8041/chanson128.mp3' },
  { ru: 'Дорожное радио', en: 'songs for the road', url: 'https://dorognoe.hostingradio.ru/dorognoe' },
];
const REACH = 2.5; const FULL = 2; const GONE = 22; const WALL = 0.2; const HUSH = 0.15; const STALL = 12000;

function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
/** the radio itself: 46 cm wide, stands on y = 0, front towards +z */
function build() {
  const g = new THREE.Group(); const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o }); const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const wood = M({ roughness: 0.35, map: picture(256, 128, (x, w, h) => { x.fillStyle = '#7a4522'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.fillStyle = i % 2 ? 'rgba(50,22,8,.22)' : 'rgba(190,120,65,.16)'; x.fillRect(0, (i * 37) % h, w, 1 + (i % 3)); } }) });
  const cloth = M({ roughness: 1, map: picture(128, 128, (x) => { x.fillStyle = '#c2a878'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 128; i += 4) { x.fillStyle = 'rgba(85,58,28,.45)'; x.fillRect(i, 0, 1, 128); x.fillRect(0, i, 128, 1); } }) });
  const face = picture(512, 96, (x, w, h) => { x.fillStyle = '#f0dca4'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a2412'; x.font = '700 24px Helvetica, Arial'; x.textAlign = 'center'; ['Москва', 'Киев', 'Рига', 'Минск', 'Омск'].forEach((t, i) => x.fillText(t, 52 + i * 102, 38)); for (let i = 0; i < 50; i++) x.fillRect(12 + i * 10, i % 5 ? 66 : 54, 2, i % 5 ? 14 : 26); });
  const dial = M({ map: face, emissiveMap: face, emissive: '#ffbe62', emissiveIntensity: 0 }); const cream = M({ color: '#e8dcc0', roughness: 0.4 }); const brass = M({ color: '#c39a4a', metalness: 0.8, roughness: 0.3 }); const dark = M({ color: '#1d1410' });
  add(new THREE.BoxGeometry(0.46, 0.28, 0.2), wood, 0, 0.16, 0); add(new THREE.BoxGeometry(0.48, 0.018, 0.22), wood, 0, 0.306, 0); add(new THREE.BoxGeometry(0.43, 0.25, 0.006), cream, 0, 0.16, 0.102);
  add(new THREE.BoxGeometry(0.4, 0.13, 0.006), cloth, 0, 0.21, 0.106); add(new THREE.PlaneGeometry(0.24, 0.05), dial, 0, 0.095, 0.107); for (const y of [0.068, 0.122]) add(new THREE.BoxGeometry(0.25, 0.004, 0.006), brass, 0, y, 0.107);
  const needle = add(new THREE.BoxGeometry(0.003, 0.046, 0.003), M({ color: '#b3202e' }), 0, 0.095, 0.109);
  const knobs = [-0.17, 0.17].map((x) => { const k = new THREE.Group(); k.position.set(x, 0.095, 0.117); g.add(k); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.026, 24), dark); c.rotation.x = Math.PI / 2; const m = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.018, 0.002), cream); m.position.set(0, 0.01, 0.014); k.add(c, m); return k; });
  for (const x of [-0.18, 0.18]) for (const z of [-0.07, 0.07]) add(new THREE.CylinderGeometry(0.014, 0.012, 0.02, 10), dark, x, 0.01, z);
  const rod = add(new THREE.CylinderGeometry(0.002, 0.003, 0.5, 6), brass, 0.27, 0.54, -0.07); rod.rotation.z = -0.32; add(new THREE.SphereGeometry(0.006, 8, 6), brass, 0.349, 0.777, -0.07);
  return { g, dial, needle, knobs };
}

/** at: [{ x, y, z, rot, table }]; on(): the player is in the game; quiet(): somebody speaks or the microphone listens; said(html, seconds): a line on the screen */
export class Radio {
  constructor({ scene, world, me, inside, at, on, quiet, blocked, said }) {
    Object.assign(this, { me, inside, on, quiet, blocked, said, level: 0, ask: false, since: 0, last: 0, fails: 0, retry: 0, held: false });
    let old = {}; try { old = JSON.parse(localStorage['town.radio'] || '{}'); } catch { /* a damaged setting is a new radio */ }
    this.i = STATIONS[old.i] ? old.i : 0; this.power = !!old.on;
    this.sets = at.map((p) => {
      const b = build(); b.g.position.set(p.x, p.y, p.z); b.g.rotation.y = p.rot; scene.add(b.g);
      if (p.table) { const m = new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.8 }); const box = (w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(p.x + x, p.y + y, p.z + z); o.castShadow = o.receiveShadow = true; scene.add(o); }; box(0.62, 0.03, 0.4, 0, -0.015, 0); for (const x of [-0.27, 0.27]) for (const z of [-0.16, 0.16]) box(0.04, p.table - 0.03, 0.04, x, -0.03 - (p.table - 0.03) / 2, z); world.addCollider([p.x - 0.31, p.z - 0.2, p.x + 0.31, p.z + 0.2, p.y + 0.3]); }
      return { ...p, ...b };
    });
    const a = this.audio = new Audio(); a.preload = 'none'; a.volume = 0; a.addEventListener('error', () => { if (this.ask) this.skip(); });
    window.gameVolume?.on.add(() => this.loud());
    addEventListener('keydown', (e) => { if (e.code === 'KeyE') this.held = !!e.repeat; if (e.code === 'KeyX' && !e.repeat && this.on() && this.near()) { this.power = true; this.fails = 0; this.tune(1); } }, true);
    this.show();
  }
  get station() { return STATIONS[this.i]; }
  near() { return !this.blocked() && this.sets.some((s) => Math.hypot(s.x - this.me.x, s.z - this.me.z) < REACH && this.inside(s.x, s.z) === this.inside(this.me.x, this.me.z)); }
  hint() { return this.near() ? `<div>${this.power ? `♪ <span lang="ru">${this.station.ru}</span> · ` : ''}E: radio, X: next station</div>` : ''; }
  /** the E key: true when it was for the radio */
  use() { if (!this.near()) return false; if (this.held) return true; this.power = !this.power; this.fails = 0; if (this.power) { this.play(); this.tell(); } else { this.stop(); this.said('Radio off.', 2); } this.keep(); return true; }
  tell(before = '') { this.said(`${before}<div class="ru" lang="ru">${this.station.ru}</div><div>${this.station.en}</div>`, 4); }
  tune(by, before) { this.i = (this.i + by + STATIONS.length) % STATIONS.length; this.play(); this.tell(before); this.keep(); }
  skip() { const bad = this.station.ru; if (++this.fails >= STATIONS.length) { this.power = false; this.stop(); this.show(); this.said('The radio finds no station. Is the internet on? Press E to try again.', 6); return; } this.tune(1, `<small>${esc(bad)} is silent, next station</small>`); }
  play() { const a = this.audio; this.ask = true; this.since = performance.now(); this.last = 0; this.retry = 0; a.src = this.station.url; this.loud(); a.play()?.catch?.((e) => { if (e?.name === 'NotAllowedError') { this.ask = false; this.retry = performance.now() + 2000; } }); }
  stop() { this.ask = false; this.retry = 0; this.audio.pause(); this.audio.removeAttribute?.('src'); this.audio.load?.(); }
  keep() { localStorage['town.radio'] = JSON.stringify({ on: this.power, i: this.i }); this.show(); }
  show() { for (const s of this.sets) { s.dial.emissiveIntensity = this.power ? 0.9 : 0; s.needle.position.x = -0.095 + this.i * 0.0475; s.knobs[0].rotation.z = this.power ? -2 : 0; s.knobs[1].rotation.z = -this.i * 0.9; } }
  /** how loud it is where the player stands, 0 to 1 */
  here() { const room = this.inside(this.me.x, this.me.z); let v = 0; for (const s of this.sets) { const f = Math.min(1, Math.max(0, 1 - (Math.hypot(s.x - this.me.x, s.z - this.me.z) - FULL) / (GONE - FULL))); v = Math.max(v, f * f * (this.inside(s.x, s.z) === room ? 1 : WALL)); } return v; }
  loud() { this.audio.volume = Math.min(1, Math.max(0, this.level * (window.gameVolume?.gain ?? 1))); }
  update(dt) {
    if (!this.power) return; const now = performance.now(); const a = this.audio;
    if (!this.ask && this.on() && now >= this.retry) this.play(); // on since last time: starts once the player is in
    const want = this.here() * (this.quiet() ? HUSH : 1); this.level += (want - this.level) * (1 - Math.exp(-dt * 10)); this.loud();
    if (!this.ask) return; if (a.currentTime !== this.last) { this.last = a.currentTime; this.since = now; if (a.currentTime > 3) this.fails = 0; } else if (now - this.since > STALL) this.skip();
  }
}
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
