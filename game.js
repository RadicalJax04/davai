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
  const body = (o) => { try { return JSON.parse(o.body); } catch { return {}; } };
  window.GAME = {
    '/api/engine': (o, reply) => reply({ ok: true, voice: true }),
    '/api/sim/saw': (o, reply) => reply({ ok: true }),
    '/api/sim/talk': async (o, reply) => reply(await answer(body(o))),
    '/api/sim/between': async (o, reply) => { const b = body(o); return reply({ ...(await answer({ who: b.who === 'dasha' ? 'fairy' : b.who, text: '' })), done: (b.line || 0) + 1 >= (b.last || 4) }); },
    '/api/stt': (o, reply) => reply({ text: '(you, out loud)', lines: [] }), '/api/stt-both': (o, reply) => reply({ text: '(you, out loud)', lines: [] }),
    '/api/tts': async (o, reply, real) => { const b = body(o); const c = await course(); const who = c.d.audio[`${b.who}|${plain(b.text)}`] ? b.who : AS[b.who] || b.who; const f = c.d.audio[`${who}|${plain(b.text)}`]; return f ? real(new URL('audio/' + f, base)) : reply({}, 503); },
  };
}
