// The microphone. It stays open while you play (only if you have allowed it), so nothing is lost at the start of a sentence and Chrome's automatic volume has settled before you speak.
// Until you press T the sound only runs through a one-second loop in memory; nothing is kept or sent.
const RATE = 16000, LOOP = RATE, PRE = .45;
const WORKLET = `registerProcessor('ear', class extends AudioWorkletProcessor { constructor() { super(); this.b = new Float32Array(640); this.n = 0; } process(i) { const c = i[0][0]; if (c) for (const v of c) { this.b[this.n++] = v; if (this.n === 640) { this.port.postMessage(this.b.slice()); this.n = 0; } } return true; } })`;
export class Ear {
  constructor() { this.loop = new Float32Array(LOOP); this.at = 0; this.full = 0; this.floor = .002; this.level = 0; this.take = null; }
  get open() { return !!this.st && this.st.getAudioTracks()[0]?.readyState === 'live'; }
  /** opens it without asking anything: only when the browser already has your permission */
  async ready() { try { if ((await navigator.permissions.query({ name: 'microphone' })).state === 'granted') await this.start(); } catch { /* asked for at the first T instead */ } }
  start() { return this.open ? Promise.resolve() : this.going ||= this.start_().finally(() => { this.going = null; }); }
  async start_() {
    this.close(); const n = this.gen = (this.gen || 0) + 1, st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, ...(localStorage.mic ? { deviceId: { ideal: localStorage.mic } } : {}) } }); if (n !== this.gen) { st.getTracks().forEach(t => t.stop()); return; } this.st = st; const c = this.ctx = new AudioContext({ sampleRate: RATE }); await c.resume(); const u = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); URL.revokeObjectURL(u); if (n !== this.gen) return;
    this.src = c.createMediaStreamSource(st); this.node = new AudioWorkletNode(c, 'ear', { numberOfOutputs: 0 }); this.node.port.onmessage = e => { if (n === this.gen) this.hear(e.data); }; this.src.connect(this.node); this.full = 0; this.name = st.getAudioTracks()[0].label; await new Promise((ok, no) => { const t0 = performance.now(), w = setInterval(() => { if (this.full > 0) { clearInterval(w); ok(); } else if (performance.now() - t0 > 3000) { clearInterval(w); no(Error('it sends no sound')); } }, 15); });
  }
  /** the microphones you can choose from; names only show once the browser may listen */
  async list() { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.label && d.deviceId !== 'communications'); }
  async pick(id) { if (id && id !== 'default') localStorage.mic = id; else delete localStorage.mic; this.close(); await this.start(); }
  close() { this.gen = (this.gen || 0) + 1; this.st?.getTracks().forEach(t => t.stop()); this.ctx?.close().catch(() => {}); this.st = this.ctx = this.node = null; this.full = 0; }
  hear(b) {
    let q = 0; for (const v of b) { q += v * v; this.loop[this.at] = v; this.at = (this.at + 1) % LOOP; } this.full = Math.min(LOOP, this.full + b.length); const l = this.level = Math.sqrt(q / b.length); this.floor = l < this.floor ? this.floor * .8 + l * .2 : Math.min(.02, this.floor * 1.004 + 1e-6);       // the noise of the room, learnt from the quietest moments
    const t = this.take; if (!t) return; t.bits.push(b); t.sec += b.length / RATE; t.peak = Math.max(t.peak, l); if (l > Math.max(.0035, this.floor * 3.2)) { if (++t.run > 1) { t.spoke = true; t.quiet = 0; } } else { t.run = 0; t.quiet += b.length / RATE; }
  }
  /** starts a recording that begins a little before now */
  begin() { const n = Math.min(this.full, Math.round(PRE * RATE)), p = new Float32Array(n); for (let i = 0; i < n; i++) p[i] = this.loop[(this.at - n + i + LOOP) % LOOP]; return this.take = { bits: [p], sec: 0, peak: 0, run: 0, quiet: 0, spoke: false }; }
  /** ends it: a wav file, brought up to a good volume */
  end() {
    const t = this.take; this.take = null; if (!t) return null; const n = t.bits.reduce((a, b) => a + b.length, 0), all = new Float32Array(n); let i = 0, top = 0; for (const b of t.bits) { all.set(b, i); i += b.length; } for (const v of all) top = Math.max(top, Math.abs(v)); let dead = 0, blocks = 0; for (let k = 0; k + 640 <= n; k += 640, blocks++) { let e = 0; for (let m = k; m < k + 640; m++) e += all[m] * all[m]; if (Math.sqrt(e / 640) < top * 1.4e-4) dead++; } t.choppy = blocks > 20 && dead / blocks > .12; /* a real room is never perfectly silent: this microphone cuts the sound between words */ const g = Math.min(40, .7 / Math.max(top, 1e-4)), d = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, x) => [...x].forEach((c, k) => d.setUint8(o + k, c.charCodeAt(0)));
    s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, RATE, true); d.setUint32(28, RATE * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 2, true); for (let k = 0; k < n; k++) d.setInt16(44 + k * 2, Math.max(-1, Math.min(1, all[k] * g)) * 32767, true); return { ...t, blob: new Blob([d.buffer], { type: 'audio/wav' }) };
  }
}
