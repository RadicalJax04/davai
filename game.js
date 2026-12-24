// The game without the computer behind it: people answer with lines they recorded for the lessons, Dasha teaches you a phrase, shops sell what you name.
{
  const base = new URL('../', location.href); window.BASE = base.href; const plain = (s) => String(s || '').replace(/\u0301/g, ''); const low = (s) => plain(s).toLowerCase().replace(/ё/g, 'е');
  const course = () => (course.p ||= fetch('/api/modules').then((r) => r.json()).then((d) => {
    const says = {}; for (const m of d.modules) for (const l of m.scene?.lines || []) if (l.who !== 'you' && d.audio[`${l.who}|${plain(l.ru)}`]) (says[l.who] ||= []).push(l);
    return { d, says, cards: d.modules.slice(0, 12).flatMap((m) => m.cards).map((c) => ({ ru: c.p.map((x) => x.ru).join(' '), en: c.en })).filter((c) => d.audio[`dasha|${plain(c.ru)}`]) }; }));
  const sim = () => (sim.p ||= fetch('/api/sim').then((r) => r.json())); const AS = { ilyich: 'lenin', zoya: 'woman', fedya: 'man', fairy: 'dasha' }; const last = {};
  const pick = (k, list) => { const l = list.length > 1 ? list.filter((x) => x !== last[k]) : list; return (last[k] = l[Math.floor(Math.random() * l.length)]); };
  const none = { tip: '', go: null, follow: null, add: [], remove: [], paid: false };
  async function answer(b) {
    const c = await course(); const t = low(b.text); const st = b.state || {};
    if (b.who === 'dasha') { if (/wait|stay|стой|жди/.test(t)) return { ...none, ru: 'Окей, жду.', en: "OK, I'm waiting.", follow: false }; const x = pick('dasha', c.cards); return { ...none, ru: x.ru, en: x.en, tip: 'Say it out loud a few times. On this page I can only teach you phrases.' }; }
    const mine = (await sim()).items.filter((i) => i.seller === b.who);
    if (mine.length && t) {
      if ((st.order || []).length && /pay|card|cash|yes|плач|карт|налич|оплат|^да/.test(t)) return { ...none, ru: 'Спаси́бо! Приходи́те ещё.', en: 'Thank you! Come again.', paid: true, pay: true };
      const want = mine.filter((i) => t.includes(low(i.ru).slice(0, Math.max(3, low(i.ru).length - 1))) || t.includes(i.en.toLowerCase()) || t.includes(low(i.tr)));
      if (want.length) { const sum = want.reduce((n, i) => n + i.price, (st.order || []).reduce((n, id) => n + (mine.find((i) => i.id === id)?.price || 0), 0)); return { ...none, ru: `${want.map((i) => i.acc || i.ru).join(', ')}. ${sum} рубле́й.`, en: `${want.map((i) => i.en).join(', ')}. ${sum} rubles.`, tip: 'To pay, say or type: плачу́ (I am paying).', add: want.map((i) => i.id) }; }
    }
    const l = pick(b.who, c.says[b.who] || c.says[AS[b.who]] || c.says.woman); return { ...none, ru: l.ru, en: l.en };
  }
  // Unlocked with a key: the real people (live.js) instead of the recorded lines.
  const level = () => { let P = {}; try { P = JSON.parse(localStorage['davai.progress'] || '{}'); } catch { /* new here */ } const n = new Set(Object.keys(P.done || {}).map((k) => k.split('.')[0])).size; return `${n < 8 ? 'A0 to A1' : n < 15 ? 'A1' : n < 22 ? 'A1 to A2' : 'A2'}; units begun: ${n}`; };
  const seeds = () => (seeds.p ||= fetch(new URL('town/extras.json', base)).then((r) => r.json())); const said = () => (said.p ||= fetch(new URL('town/say/index.json', base)).then((r) => r.json()).catch(() => ({}))); // the shops' customers, and what they were recorded saying
  const live = () => (live.p ||= (window.OPEN || Promise.resolve(null)).then(async (o) => (o?.key ? window.LIVE(o, (await sim()).items, level, await seeds()) : null)));
  window.OPEN?.then((o) => { const n = document.getElementById?.('webnote'); if (o?.key && n) n.textContent = 'Everyone here has a life of their own and remembers you. They talk to each other too, and about you. Hold T and talk to whoever is closest, or press Enter to type, in Russian or English. The first time you talk, your browser fetches 250 MB to understand speech. Dasha is a fairy who stays away until you press Q: then she comes to coach you, or goes to ask someone something for you.'; });
  const failed = (reply, e) => reply({ error: e.message }, 502);
  const stream = (l, b) => new Response(new ReadableStream({ async start(c) { const line = (x) => c.enqueue(new TextEncoder().encode(JSON.stringify(x) + '\n')); try { line(await l.talk(b, (ru) => line({ early: true, ru }))); } catch (e) { line({ error: e.message }); } c.close(); } }));
  // New lines have no recording, so the browser's own Russian voice reads them, if it has one.
  const aloud = (text, who) => new Promise((ok) => { const S = window.speechSynthesis; const v = S?.getVoices().filter((x) => /^ru/i.test(x.lang)); if (!v?.length) return ok(false); S.cancel(); const u = new SpeechSynthesisUtterance(plain(text)); u.lang = 'ru-RU'; u.voice = v[0]; u.volume = Math.min(1, window.gameVolume?.gain ?? 1); u.pitch = 0.75 + ([...who].reduce((n, c) => n + c.charCodeAt(0), 0) % 7) * 0.1; const end = () => { clearTimeout(t); ok(true); }; const t = setTimeout(end, 3000 + text.length * 130); u.onend = u.onerror = end; S.speak(u); });
  // Chess moves are recorded in pieces, "Конь берёт" and "эф три", and put together here.
  const xw = (who) => (/^(x[1-6]|g[125]|bar|gym|tools)$/.test(who) ? 'xm' : 'xf');
  const pieces = (S, who, text) => { const out = []; let t = text.trim(); while (t) { const stop = /^[.,\s]+/.exec(t); if (stop) { t = t.slice(stop[0].length); if (/[.,]/.test(stop[0]) && out.length) out.at(-1).gap = 0.22; continue; } let n = t.length; while (n && !(S[`${who}|${t.slice(0, n)}`] && !/^[а-яё]/i.test(t.slice(n)))) n--; if (!n) return null; out.push({ f: S[`${who}|${t.slice(0, n)}`], gap: 0 }); t = t.slice(n); } return out.length ? out : null; };
  const joined = async (list) => { try {
    const R = 24000; const ac = new OfflineAudioContext(1, 1, R); const bits = await Promise.all(list.map(async (p) => ac.decodeAudioData(await (await fetch(new URL('town/say/' + p.f, base))).arrayBuffer()))); const n = bits.reduce((s, b, i) => s + b.length + Math.round(list[i].gap * R), 0);
    const v = new DataView(new ArrayBuffer(44 + n * 2)); const w = (i, s) => [...s].forEach((c, k) => v.setUint8(i + k, c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    let o = 44; bits.forEach((b, i) => { for (const x of b.getChannelData(0)) { v.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; } o += Math.round(list[i].gap * R) * 2; }); return new Response(v.buffer, { headers: { 'content-type': 'audio/wav' } });
  } catch (e) { console.warn('chess voice', e); return null; } };
  const quiet = () => { const n = 800; const b = new DataView(new ArrayBuffer(44 + n)); const w = (i, s) => [...s].forEach((c, k) => b.setUint8(i + k, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); return new Response(b.buffer, { headers: { 'Content-Type': 'audio/wav' } }); };
  // The microphone: speech becomes text right here in the browser (town/hear/worker.js). The first time it fetches the speech model.
  const HEAR = { n: 0, wait: new Map() }; const MODEL = 'encoder_model_quantized.onnx';
  const note = (t) => { let d = document.getElementById('hearnote'); if (!t) return d?.remove(); if (!d) { d = document.createElement('div'); d.id = 'hearnote'; d.setAttribute('role', 'status'); d.style.cssText = 'position:fixed;top:24px;left:50%;transform:translateX(-50%);z-index:30;background:#14161c;color:#e6e9f0;border-left:3px solid #b3121d;padding:12px 18px;font:16px/1.45 Inter,"Noto Sans",sans-serif;pointer-events:none'; document.body.appendChild(d); } d.textContent = t; };
  const worker = () => { if (HEAR.w) return HEAR.w; const w = (HEAR.w = new Worker(new URL('town/hear/worker.js' + (window.HEAR_MODELS ? '?models=' + encodeURIComponent(window.HEAR_MODELS) : ''), base), { type: 'module' }));
    const drop = (why) => { note(''); for (const f of HEAR.wait.values()) f({ error: why }); HEAR.wait.clear(); HEAR.w = null; w.terminate(); };
    w.onerror = () => drop('this browser could not start the speech program. Press Enter and type it.');
    w.onmessage = ({ data: d }) => { if (d.of) return HEAR.new && note(`Learning to understand you: ${Math.round((100 * d.got) / d.of)}% of ${Math.round(d.of / 1e6)} MB. Only the first time.`); if (d.ready) return note(''); if (d.error) { console.error('hear', d.error); note(''); d.error = 'the speech program did not load or run. Press Enter and type it.'; } HEAR.wait.get(d.id)?.(d); HEAR.wait.delete(d.id); }; return w; };
  const toEar = (m) => new Promise((ok) => { const id = ++HEAR.n; HEAR.wait.set(id, ok); worker().postMessage({ id, ...m }, m.buf ? [m.buf] : []); });
  const had = async () => { try { const c = await caches.open('transformers-cache'); return (await c.keys()).some((q) => q.url.includes(MODEL)); } catch { return false; } };
  const heard = async (o, reply, both) => { if (!window.Worker) return reply({ text: '(you, out loud)', lines: [] }); HEAR.new = !(await had()); const d = await toEar({ buf: await o.body.arrayBuffer(), both }); return d.error ? reply({ error: d.error }, 503) : reply({ text: d.text, lang: d.lang, lines: [] }); };
  const body = (o) => { try { return JSON.parse(o.body); } catch { return {}; } };
  window.GAME = {
    '/api/engine': (o, reply) => { if (window.Worker) had().then((y) => { if (y) toEar({}); }); return reply({ ok: true, voice: true }); }, // fetched before: get it ready now
    '/api/sim/saw': async (o, reply) => { (await live())?.saw(body(o)); return reply({ ok: true }); },
    '/api/sim/talk': async (o, reply) => { const l = await live(); const b = body(o); return l ? stream(l, b) : reply(await answer(b.extra ? { ...b, who: b.extra.id } : b)); },
    '/api/sim/between': async (o, reply) => { const b = body(o); const l = await live(); if (l) return l.between(b).then(reply, (e) => failed(reply, e)); return reply({ ...(await answer({ who: b.who === 'dasha' ? 'fairy' : b.who, text: '' })), done: (b.line || 0) + 1 >= (b.last || 4) }); },
    '/api/stt': (o, reply) => heard(o, reply, false), '/api/stt-both': (o, reply) => heard(o, reply, true),
    '/api/tts': async (o, reply, real) => { const b = body(o); const c = await course(); const who = c.d.audio[`${b.who}|${plain(b.text)}`] ? b.who : AS[b.who] || b.who; const f = c.d.audio[`${who}|${plain(b.text)}`]; if (f) return real(new URL('audio/' + f, base)); const S = await said(); const t = plain(b.text); const g = S[`${b.who}|${t}`] || S[`${xw(b.who)}|${t}`] || S[`x|${t}`]; if (g) return real(new URL('town/say/' + g, base)); const cut = pieces(S, b.who, t) || pieces(S, xw(b.who), t); const whole = cut && (await joined(cut)); if (whole) return whole; return (await live()) && (await aloud(b.text, b.who)) ? quiet() : reply({}, 503); },
  };
}
