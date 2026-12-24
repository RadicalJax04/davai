'use strict';
const $ = (s, r = document) => r.querySelector(s); const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plain = (s) => s.replace(/\u0301/g, ''); const full = (c) => c.p.map((x) => x.ru).join(' ');
let mods, audioIndex, P, run = 0; // run changes whenever a screen changes, which stops anything left over from the old one
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- progress ----------
const today = (d = new Date()) => d.toLocaleDateString('sv');
function save() { stats(); fetch('/api/progress', { method: 'POST', body: JSON.stringify(P) }).catch(() => {}); }
function xp(n) {
  if (P.day !== today()) { P.streak = P.day === today(new Date(Date.now() - 864e5)) ? P.streak + 1 : 1; P.day = today(); P.todayXp = 0; }
  P.xp += n; P.todayXp += n; save();
}
function mark(id, ok) { // spaced repetition: right doubles the wait, wrong brings it back now
  const c = P.cards[id] || { days: 0 }; c.days = ok ? Math.max(1, c.days * 2) : 0; c.due = Date.now() + c.days * 864e5 - 36e5; P.cards[id] = c;
  P.combo = ok ? P.combo + 1 : 0; if (ok) xp(10 + Math.min(P.combo, 10) * 2); else save();
}
function stats() { $('#stats').innerHTML = `<span><b>${P.streak}</b> day streak</span><span><b>${P.combo}</b> in a row</span><span><b>${P.xp}</b> points</span>`; }

// ---------- sound ----------
let player = new Audio();
// one volume for the lessons and the game: the same saved number
let level = Math.min(1, Math.max(0, parseFloat(localStorage['town.volume'] ?? '1'))) || 0;
const sound = (src) => { const a = new Audio(src); a.volume = level * level; return a; };
{ const r = $('#volume'); const show = () => { r.value = Math.round(level * 100); $('#volumeN').textContent = `${r.value}%`; player.volume = level * level; }; show();
  r.oninput = () => { level = r.value / 100; localStorage['town.volume'] = String(level); show(); }; r.onchange = () => r.blur();
  addEventListener('storage', (e) => { if (e.key === 'town.volume' && e.newValue !== null) { level = Math.min(1, Math.max(0, parseFloat(e.newValue))) || 0; show(); } }); }
function play(who, text, rate = 1) {
  const f = audioIndex[`${who}|${plain(text)}`]; player.pause(); player.dispatchEvent(new Event('stop'));
  if (!f) return sleep(900 + text.length * 55); // not recorded yet: leave time to read it
  const a = player = sound('audio/' + f); a.playbackRate = rate;
  return new Promise((r) => { a.onended = a.onerror = r; a.addEventListener('stop', r); a.play().catch(r); });
}

// ---------- microphone: the Wick/Dilch recipe (hold to talk, or tap and it stops when you go quiet) ----------
// The mic stays open during a lesson with a half-second look-back, because opening it at the key press loses the first word.
let rec = null; let ear = null; let known = []; let like = []; // known: the lines you could be saying here; like: which of them the last one sounded most like
const fits = (want) => { const w = plain(want); const i = like.findIndex((l) => l[0] === w); return i === 0 ? like[0][1] > 0 : i === 1 && like[0][1] - like[1][1] < 0.12 && like[1][1] > 0.4; };
async function listen(btn, held, both) {
  player.pause(); player.dispatchEvent(new Event('stop'));
  ear ||= new (await import('./ear.js')).Ear(); await ear.start();
  const take = ear.begin(); const t0 = Date.now(); btn.classList.add('live'); btn.textContent = '● Listening';
  await new Promise((ok) => { const w = setInterval(() => { if (!rec) { clearInterval(w); ok(); } else if (!held.held && ((take.spoke && take.quiet > 1.1) || (!take.spoke && Date.now() - t0 > 7000))) { clearInterval(w); ok(); } }, 40); rec = { state: 'recording', stop: () => { rec = null; } }; });
  rec = null; const out = ear.end(); btn.classList.remove('live'); btn.textContent = 'One moment…';
  if (!out?.spoke || Date.now() - t0 < 300) return '';
  like = []; const res = await fetch(both ? '/api/stt-both' : '/api/stt', { method: 'POST', body: out.blob, headers: known.length && !both ? { 'X-Lines': encodeURIComponent(JSON.stringify(known)) } : {} }); const j = await res.json(); like = j.lines || [];
  if (!res.ok) throw new Error(j.error); return j.text || '';
}
let micBtn = null;
function micButton(label, onText) { const b = document.createElement('button'); b.className = 'mic'; b.textContent = 'I said it out loud'; b.start = () => onText('*'); b.end = () => {}; b.onclick = () => b.start(); micBtn = b; return b; }
function micButtonAtHome(label, onText, onError, both = false) {
  const b = document.createElement('button'); b.className = 'mic'; const ref = { held: false }; let busy = false; let down = 0; b.textContent = label;
  b.start = async () => {
    if (busy) { if (rec && !ref.held) rec.stop(); return; }
    busy = true; ref.held = true; down = Date.now(); const my = run; let text = ''; let err = null;
    try { text = await listen(b, ref, both); } catch (e) { err = e; }
    busy = false; b.textContent = label; if (my !== run) return;
    if (err) onError(err.name === 'NotAllowedError' ? 'The browser blocked the microphone. Allow it in the address bar, then try again.' : err.name === 'NotFoundError' ? 'No microphone found.' : err.message);
    else onText(text);
  };
  b.end = () => { if (!ref.held) return; ref.held = false; if (Date.now() - down > 450) setTimeout(() => rec && rec.state === 'recording' && rec.stop(), 350); };
  b.onpointerdown = (e) => { e.preventDefault(); b.start(); }; b.onpointerup = b.onpointerleave = b.end; micBtn = b; return b;
}
addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat && !/INPUT|BUTTON|A/.test(e.target.tagName) && micBtn?.isConnected) { e.preventDefault(); micBtn.start(); } });
addEventListener('keyup', (e) => { if (e.code === 'Space' && micBtn?.isConnected && !/INPUT/.test(e.target.tagName)) micBtn.end(); });

// ---------- did you say it? ----------
const norm = (s) => plain(s).toLowerCase().replace(/ё/g, 'е').replace(/[^а-я0-9 ]/g, ' ').replace(/здравствуйте|здрасте|здрасти/g, 'здрасьте').replace(/сейчас|счас|щяс/g, 'щас').replace(/(^| )нет(?= |$)/g, '$1не').replace(/ +/g, ' ').trim();
// Compare how it sounds, not how it is spelled: unstressed о/а and е/и, hard/soft and voiced/unvoiced pairs count as the same.
const fold = (s) => norm(s).replace(/[ьъ]/g, '').replace(/[оa]/g, 'а').replace(/[еэяы]/g, 'и').replace(/ю/g, 'у').replace(/б/g, 'п').replace(/в/g, 'ф').replace(/г/g, 'к').replace(/д/g, 'т').replace(/з/g, 'с').replace(/ж/g, 'ш').replace(/щ/g, 'ш').replace(/й/g, 'и').replace(/(.)\1+/g, '$1').replace(/ /g, '');
const near = (a, b) => { a = fold(a); b = fold(b); if (!a) return 0; const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const x = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] !== b[j - 1])); prev = x; } } return 1 - d[b.length] / Math.max(a.length, b.length); };
const said = (heard, want, others = []) => { if (heard === '*') return true; const s = near(heard, want); return s >= 0.6 && others.every((o) => plain(o) === plain(want) || near(heard, o) <= s + 1e-9); };

// ---------- screens ----------
function screen(html) { run++; player.pause(); player.dispatchEvent(new Event('stop')); if (rec) rec.stop(); app.innerHTML = html; scrollTo(0, 0); return run; }
const phrase = (c) => `<div class="phrase">${c.p.map((x, i) => `<div class="piece" style="--c:var(--c${i % 4})"><span class="ru" lang="ru">${esc(x.ru)}</span><span class="tr">${esc(x.tr)}</span><span class="en">${esc(x.en)}</span></div>`).join('')}</div>`;
const dueAll = () => mods.flatMap(due); const due = (m) => m.cards.filter((c) => P.cards[c.id] && P.cards[c.id].due < Date.now());
let cur = null; // the module you are in
const go = (h) => { const to = '#' + (h ? `${cur.id}/${h}` : cur.id); if (location.hash === to) route(); else location.hash = to; };
const done = (m, k) => P.done[`${m.id}.${k}`]; const finish = (m, k, pts) => { const first = !done(m, k); P.done[`${m.id}.${k}`] = today(); xp(first ? pts : Math.round(pts / 4)); go(''); };

const pickSome = (a, n) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).slice(0, n).map((x) => x[1]);
/** set: which part of the unit's lines; reviewOnly: whatever is due, in this unit or (m null) everywhere; only: one line */
function words(m, set, reviewOnly, only) {
  const mine = m ? (set ? SETS(m)[set - 1] : m.cards) : dueAll(); const key = `w${set}`; const fresh = mine.filter((c) => !P.cards[c.id]); const carryOn = !reviewOnly && !done(m, key) && fresh.length;
  const cards = only ? [only] : reviewOnly ? (m ? due(m) : shuffle(mine)) : carryOn ? fresh : mine; if (!cards.length) return m ? go('') : void (location.hash = '#');
  const near = m ? m.cards : mods.flatMap((x) => x.cards.filter((c) => P.cards[c.id])); const warm = reviewOnly || only ? [] : pickSome(dueAll().filter((c) => !mine.includes(c)), 5); // a few older lines first, so nothing learnt is left to rot
  // Each line is learnt and said once, then met once more later in a different kind of exercise. A miss comes back once, never in a loop.
  const kinds = ['meaning', 'build', 'reply']; const q = []; const later = []; const again = new Set(); let k = 0;
  const other = (c) => { let x = kinds[k++ % 3]; if (x === 'reply' && !c.reply) x = 'build'; if (x === 'build' && c.p.length < 2) x = 'meaning'; return x; };
  warm.forEach((c) => q.push([Math.random() < 0.5 ? 'say' : other(c), c])); cards.forEach((c) => { if (reviewOnly) { q.push([Math.random() < 0.5 ? 'say' : other(c), c]); return; } if (!c.mix) q.push(['learn', c]); q.push(['say', c]); if (!c.mix) later.push(c); if (later.length > 3) { const x = later.shift(); q.push([other(x), x]); } });
  let at = 0; const next = () => { at++; at < q.length ? show() : !m ? void (location.hash = '#') : reviewOnly || only ? go('') : finish(m, key, 100); };
  const bar = () => `<div class="bar"><i style="width:${(100 * at) / q.length}%"></i></div>`;
  function show() {
    const [kind, c] = q[at]; const text = full(c); const others = near.map(full); known = [...new Set(others.map(plain))];
    if (kind === 'learn') {
      screen(`${bar()}<div class="drill"><div class="big">${esc(c.en)}</div>${phrase(c)}<div class="row"><button class="quiet" id="hear">Hear it</button><button class="quiet" id="slow">Slower</button><button id="next">Now say it</button></div>
        ${c.note ? `<div class="note"><p>${esc(c.note)}</p></div>` : ''}${c.grammar ? `<div class="note"><h2>${esc(c.grammar.title)}</h2><p>${esc(c.grammar.body)}</p><table>${c.grammar.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}</div>`);
      play('dasha', text); $('#hear').onclick = () => play('dasha', text); $('#slow').onclick = () => play('dasha', text, 0.7); $('#next').onclick = next; return;
    }
    const top = { say: `<div class="cue">${c.mix ? 'You have not seen this one. Build it.' : 'How do you say'}</div><div class="big">${esc(c.en)}</div>`, meaning: '<div class="cue">What did she just say?</div>', build: `<div class="cue">Put it together</div><div class="big">${esc(c.en)}</div>`, reply: kind === 'reply' ? `<div class="cue">Answer: ${esc(c.en)}</div><div class="big ru" lang="ru">${esc(c.reply[0])}</div><div class="cue">${esc(c.reply[1])}</div>` : '' }[kind];
    const my = screen(`${bar()}<div class="drill">${top}${kind === 'say' && c.hint ? `<div class="cue">${esc(c.hint)}</div>` : ''}<div id="ans"></div><div class="heard" id="heard" aria-live="polite"></div><div class="row" id="row"></div></div>`);
    const row = $('#row'); const heard = $('#heard'); let tries = 0;
    const reveal = (ok) => {
      mark(c.id, ok); if (!ok && !reviewOnly && !again.has(c.id)) { again.add(c.id); q.push([c.p.length > 1 ? 'build' : 'meaning', c]); }
      $('#ans').innerHTML = phrase(c); row.innerHTML = '<button class="quiet" id="hear">Hear it</button><button id="next">Next</button>'; $('#hear').onclick = () => play('dasha', text); $('#next').onclick = next; $('#next').focus(); play('dasha', text);
    };
    const button = (label, f, cls = 'quiet') => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = () => f(b); row.append(b); return b; };
    if (kind === 'meaning') {
      play('dasha', text); button('Hear it again', () => play('dasha', text));
      for (const o of pickSome([c, ...pickSome(near.filter((x) => x.en !== c.en), 2)], 3)) button(o.en, () => { heard.innerHTML = o === c ? '<span class="good">Да!</span>' : `<span class="bad">Не.</span> It's "${esc(c.en)}"`; reveal(o === c); }); return;
    }
    if (kind === 'build') {
      const want = c.p.map((x) => x.ru); const bare = (s) => plain(s).toLowerCase().replace(/[^а-яё-]/g, ''); const extra = pickSome([...new Set(near.flatMap((x) => x.p.map((y) => y.ru)))].filter((x) => !want.some((w) => bare(w) === bare(x))), 2); const got = [];
      const line = () => { heard.innerHTML = `<span class="ru" style="font-size:34px;color:var(--ink)">${esc(got.map((b) => b.textContent).join(' ')) || '&nbsp;'}</span>`; }; line();
      for (const w of pickSome([...want, ...extra], 9)) button(bare(w), (b) => { if (got.includes(b)) got.splice(got.indexOf(b), 1); else got.push(b); b.style.opacity = got.includes(b) ? 0.35 : 1; line(); if (got.length === want.length) { const ok = got.every((x, i) => x.textContent === bare(want[i])); heard.insertAdjacentHTML('beforeend', `<div class="${ok ? 'good' : 'bad'}">${ok ? 'Да!' : 'Почти.'}</div>`); reveal(ok); } }); return;
    }
    if (kind === 'reply') play('dasha', c.reply[0]); heard.textContent = 'Say it out loud, then press the button.';
    row.append(micButton('Say it', (t) => {
      if (my !== run) return; if (!t) { heard.textContent = "I didn't hear anything. Try again."; return; }
      const ok = said(t, text, others) || fits(text); fetch('/api/heard', { method: 'POST', body: JSON.stringify({ want: plain(text), heard: t, ok }) }).catch(() => {});
      if (ok) { heard.innerHTML = '<span class="good">Да!</span>'; reveal(true); } else if (++tries >= 2) { heard.innerHTML = `<span class="bad">Не.</span> I heard: ${esc(t)}`; reveal(false); } else heard.innerHTML = `<span class="bad">Почти.</span> I heard: ${esc(t)}. One more go.`;
    }, (e) => { heard.textContent = e; })); button('Show me', () => reveal(false)); button('I said it right', () => reveal(true));
  }
  show();
}

async function talk(m) {
  const s = m.scene; const line = Object.fromEntries(s.lines.map((l) => [l.id, l])); const trOf = {}; m.cards.forEach((c) => { trOf[plain(full(c))] = c.p.map((x) => x.tr).join(' '); });
  const asks = s.parts.flatMap((p) => p.asks.map((a) => a.ru)); known = [...new Set([...asks, ...m.cards.map(full)].map(plain))]; const my = screen(`<div class="wide"><div class="bar"><i id="pb"></i></div><h1>${esc(s.title)}</h1><div class="stage cinema" id="stage"></div><div class="subs" id="subs" aria-live="polite"></div><div class="row" id="row"></div></div>`); const set = await filmSet($('#stage'), s, m, 'scene'); if (my !== run) return; $('#row').innerHTML = '<button id="play">Play</button>';
  await new Promise((r) => { $('#play').onclick = r; }); const live = () => my === run; const row = $('#row'); const subs = $('#subs');
  const total = 3 + s.parts.reduce((n, p) => n + 1 + p.asks.length, 0) + s.lines.length; let n = 0; const tick = () => { $('#pb').style.width = `${(100 * ++n) / total}%`; };
  const stage = (w, l) => (w ? set.act(l || { who: w }) : set.hush());
  const guide = async (t) => { if (!live()) return; stage(null); subs.innerHTML = `<div class="big">${esc(t)}</div>`; await play('guide', t); if (live()) await sleep(250); };
  const speak = async (l, rate) => { if (!live()) return; stage(l.who, l); subs.innerHTML = `<div class="ru" lang="ru">${esc(l.ru)}</div><div>${esc(l.en)}</div>`; await play(l.who, l.ru, rate); if (live()) { stage(null); await sleep(350); } };
  const all = async (bar) => { row.innerHTML = ''; for (const l of s.lines) { await speak(l); if (bar && live()) tick(); } };
  // You have to answer out loud before the video carries on.
  const answer = (prompt, want, hintLine) => new Promise((ok) => {
    if (!live()) return ok(false); let tries = 0; subs.innerHTML = `<div class="big">${esc(prompt)}</div><div class="heard" id="heard">${hintLine || 'Answer out loud, then press the button.'}</div>`; row.innerHTML = '';
    const end = async (good) => { P.combo = good ? P.combo + 1 : 0; if (good) xp(15); else save(); row.innerHTML = ''; subs.innerHTML = `<div class="ru" lang="ru">${esc(want)}</div><div class="tr">${esc(trOf[plain(want)] || '')}</div><div class="${good ? 'good' : ''}">${good ? 'Да!' : 'Listen, then say it with her.'}</div>`; await play('dasha', want, good ? 1 : 0.8); if (!good && live()) await sleep(2500); ok(good); };
    row.append(micButton('Answer', (t) => { if (!live()) return ok(false); if (t && (said(t, want, asks) || fits(want))) return end(true); if (t && ++tries >= 2) return end(false); $('#heard').textContent = t ? `I heard: ${t}. Again.` : "I didn't hear anything. Again."; }, (e) => { $('#heard').textContent = e; }));
    const b = document.createElement('button'); b.className = 'quiet'; b.textContent = 'Tell me'; b.onclick = () => end(false); row.append(b);
  });
  await guide(s.intro); await all(false); if (!live()) return; tick(); await guide(s.break);
  for (const p of s.parts) {
    await guide(p.say); if (!live()) return; tick(); for (const id of p.lines) await speak(line[id], 0.85);
    for (const a of p.asks) { if (!live()) return; stage(null); subs.innerHTML = `<div class="big">${esc(a.en)}</div>`; await play('guide', a.en); await answer(a.en, a.ru); if (!live()) return; tick(); }
  }
  await guide(s.replay);
  for (const l of s.lines) { if (!live()) return; if (l.who === 'you') { stage('you', { ...l, wait: true }); await answer(l.en, l.ru, 'Your line.'); } else await speak(l); if (live()) tick(); }
  await guide(s.outro); await all(false); if (!live()) return; tick();
  row.innerHTML = '<button id="fin">Done</button><button class="quiet" id="again">Watch again</button>'; $('#fin').onclick = () => finish(m, 'talk', 150); $('#again').onclick = async () => { const keep = row.innerHTML; await all(false); if (live()) { row.innerHTML = keep; $('#fin').onclick = () => finish(m, 'talk', 150); $('#again').remove(); } };
}

async function write(m) {
  let n = 0; const next = () => { if (n >= m.write.length) return finish(m, 'write', 80); const w = m.write[n]; const c = m.cards.find((x) => x.id === w.card);
    screen(`<div class="bar"><i style="width:${(100 * n) / m.write.length}%"></i></div><div class="drill"><div class="cue">Write this in Russian, on paper</div><div class="big">${esc(c.en)}</div><div id="ans"></div><div class="row" id="row"><button id="peek">Check it</button><button class="quiet" id="hear">Hear it</button></div></div>`);
    play('dasha', w.ru); $('#hear').onclick = () => play('dasha', w.ru); $('#peek').onclick = () => { $('#ans').innerHTML = `<div class="big ru" lang="ru">${esc(w.ru)}</div>`; $('#row').innerHTML = '<button id="yes">I got it right</button><button class="quiet" id="no">Not quite</button>'; $('#yes').onclick = () => { mark(w.card, true); n++; next(); }; $('#no').onclick = () => { mark(w.card, false); n++; next(); }; }; };
  next();
}
async function writeAtHome(m) {
  let i = 0; let stream;
  const stop = () => stream?.getTracks().forEach((t) => t.stop());
  async function show() {
    const w = m.write[i]; const c = m.cards.find((x) => x.id === w.card);
    const my = screen(`<div class="bar"><i style="width:${(100 * i) / m.write.length}%"></i></div><div class="drill"><div class="cue">Write this in Russian, on paper</div><div class="big">${esc(c.en)}</div><div id="ans"></div><div class="row"><button class="quiet" id="hear">Hear it</button><button class="quiet" id="peek">Show the letters</button></div><div class="cam"><video id="v" autoplay muted playsinline></video></div><div class="heard" id="heard" aria-live="polite">Hold your page up to the camera. The screen flashes white to light it.</div><div class="row" id="row"><button id="shot">Take the photo</button></div><p class="cue">The photo goes to Claude to be read. It isn't saved in this app.</p></div>`);
    play('dasha', w.ru); $('#hear').onclick = () => play('dasha', w.ru); $('#peek').onclick = () => { $('#ans').innerHTML = `<div class="big ru" lang="ru">${esc(w.ru)}</div>`; };
    try { stream ||= await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch (e) { if (my === run) { $('#heard').textContent = e.name === 'NotAllowedError' ? 'The browser blocked the camera. Allow it in the address bar, then reload.' : 'No camera found.'; $('#shot').disabled = true; } return; }
    if (my !== run) return location.hash.endsWith('/write') ? null : stop();
    const v = $('#v'); v.srcObject = stream;
    $('#shot').onclick = async () => {
      const f = document.createElement('div'); f.className = 'flash'; document.body.append(f); for (const k of [3, 2, 1]) { f.textContent = k; await sleep(700); } f.textContent = ''; await sleep(500);
      const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0); f.remove(); if (my !== run) return;
      $('#shot').disabled = true; $('#heard').textContent = 'Reading your page…';
      try {
        const r = await fetch('/api/notebook', { method: 'POST', body: JSON.stringify({ image: cv.toDataURL('image/jpeg', 0.88), target: plain(w.ru) }) }); const j = await r.json(); if (my !== run) return; if (!r.ok) throw new Error(j.error);
        $('#heard').innerHTML = `<span class="${j.ok ? 'good' : 'bad'}">${j.ok ? 'Да!' : 'Почти.'}</span> ${j.seen ? `I read: ${esc(j.seen)}. ` : ''}${esc(j.note)}`; mark(w.card, !!j.ok);
        $('#ans').innerHTML = `<div class="big ru" lang="ru">${esc(w.ru)}</div>`; const b = document.createElement('button'); b.textContent = 'Next'; b.className = j.ok ? '' : 'quiet'; b.onclick = () => { if (++i < m.write.length) show(); else { stop(); finish(m, 'write', 80); } }; if (!$('#row').children[1]) $('#row').append(b);
      } catch (e) { if (my === run) $('#heard').textContent = `Couldn't read the page: ${e.message}`; }
      if (my === run) { $('#shot').disabled = false; $('#shot').textContent = 'Try again'; }
    };
  }
  addEventListener('hashchange', stop, { once: true }); show();
}

function tutor(m) {
  const chat = []; let turns = 0;
  const my = screen(`<div class="split" style="align-items:start"><div class="stage" id="stage">${drawScene(null, false)}</div><div><div class="chat" id="chat" aria-live="polite"></div><div class="heard" id="heard"></div><div class="row" style="justify-content:start" id="row"></div><form class="row" style="justify-content:start;margin-top:16px" id="f"><input id="t" placeholder="Or type, in Russian or English" aria-label="Your message"><button class="quiet">Send</button></form><p style="margin-top:20px"><button class="quiet" id="fin">Finish</button></p></div></div>`);
  let voice = null; const add = (h, c) => { $('#chat').insertAdjacentHTML('beforeend', `<div class="msg ${c}">${h}</div>`); $('#chat').lastChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  let busy = false;
  async function turn(text) {
    if (busy || my !== run) return; busy = true; if (text) { chat.push({ who: 'you', text }); add(`<div class="ru">${esc(text)}</div>`, 'you'); turns++; }
    $('#heard').textContent = 'Dasha is thinking…';
    try {
      const r = await fetch('/api/tutor', { method: 'POST', body: JSON.stringify({ module: m.id, chat }) }); const j = await r.json(); if (my !== run) return; if (!r.ok || !j.ru) throw new Error(j.error || 'no answer');
      chat.push({ who: 'dasha', text: plain(j.ru) }); add(`<div class="ru" lang="ru">${esc(j.ru)}</div><small>${esc(j.en)}</small>${j.tip ? `<p class="tip">${esc(j.tip)}</p>` : ''}`, ''); if (text) xp(12); $('#heard').textContent = '';
      voice ??= (await fetch('/api/engine').then((x) => x.json()).catch(() => ({}))).voice || false; if (my !== run) return;
      if (voice) { const a = await fetch('/api/tts', { method: 'POST', body: JSON.stringify({ text: j.ru, who: 'dasha' }) }); if (a.ok && my === run) { $('#stage').innerHTML = drawScene('dasha', false); player = sound(URL.createObjectURL(await a.blob())); player.onended = () => my === run && ($('#stage').innerHTML = drawScene(null, false)); player.play().catch(() => {}); } }
    } catch (e) { if (my === run) $('#heard').textContent = `Dasha didn't answer: ${e.message}. Send it again.`; if (text) { chat.pop(); } }
    busy = false;
  }
  $('#row').append(micButton('Talk', (t) => { if (t) turn(t); else $('#heard').textContent = "I didn't hear anything. Try again."; }, (e) => { $('#heard').textContent = e; }, true));
  $('#f').onsubmit = (e) => { e.preventDefault(); const t = $('#t').value.trim(); if (t && !busy) { $('#t').value = ''; turn(t); } }; $('#fin').onclick = () => (turns >= 4 ? finish(m, 'tutor', 120) : go('')); turn();
}

// ---------- the menu: every unit, its lessons, and everything inside them ----------
function menu() {
  const box = $('#menu'); const state = (c) => { const p = P.cards[c.id]; return !p ? ['new', 'New'] : p.due < Date.now() ? ['due', 'Review'] : ['ok', 'Learnt']; };
  const line = (ru, en, extra = '') => `<li>${extra}<span><span class="ru" lang="ru">${esc(ru)}</span><small>${esc(en)}</small></span></li>`; const seen = (m, k) => done(m, k); const said = (ls) => `<ul>${ls.map((l) => line(l.ru, l.en, `<b>${esc(NAME[l.who] || l.who || '')}</b>`)).join('')}</ul>`;
  const inside = (m, k) => k[0] === 't' && k !== 'talk' && k !== 'tutor' ? `<ul>${m.teach[k[1] - 1].steps.filter((s) => s.show).flatMap((s) => s.show).map((x) => line(x[0], x[1])).join('')}</ul>`
    : /^w\d/.test(k) ? `<ul>${SETS(m)[k[1] - 1].map((c) => { const [s, t] = state(c); return `<li><button class="line" data-to="${m.id}/line/${c.id}"><span><span class="ru" lang="ru">${esc(full(c))}</span><small>${esc(c.en)}</small></span><span class="st ${s}">${t}</span></button></li>`; }).join('')}</ul>`
      : k === 'talk' ? said(m.scene.lines) : k === 'write' ? `<ul>${m.write.map((w) => line(w.ru, m.cards.find((c) => c.id === w.card).en)).join('')}</ul>` : k === 'tutor' ? '<p>An open conversation about this unit. She remembers what you said earlier in it.</p>'
        : seen(m, k) ? said(m[k].lines) : `<p>${esc(m[k].before || 'You see the words here once you have done it.')}</p>`;
  const unitBox = (m) => { const s = STEPS(m); const n = s.length - left(m).length; const d = due(m).length; return `<details class="unit"${m === cur ? ' open' : ''}><summary><span>${mods.indexOf(m) + 1}. ${esc(m.title)}</span><small>${n} of ${s.length} lessons done</small></summary><p>${esc(m.goal)}</p><p class="cue"><a href="#${m.id}" data-to="${m.id}">Open the unit</a>${d ? ` · <a href="#" data-to="${m.id}/review">Review ${d} ${d === 1 ? 'line' : 'lines'}</a>` : ''}</p>
    ${s.map(([k, t, kind, sub]) => `<div class="les"><details><summary><span>${esc(t)}</span><small>${esc(kind)} · ${done(m, k) ? 'Done' : esc(sub)}</small></summary>${inside(m, k)}</details><button class="quiet" data-to="${m.id}/${k}" aria-label="${done(m, k) ? 'Again' : 'Start'}: ${esc(t)}">${done(m, k) ? 'Again' : 'Start'}</button></div>`).join('')}</details>`; };
  box.innerHTML = `<div class="mhead"><h2>All lessons</h2><button class="quiet" id="menuX">Close</button></div>${course.parts.map((p, i) => { const us = p.units.map((id) => mods.find((m) => m.id === id)).filter(Boolean); return us.length ? `<section><h3>Part ${i + 1}. ${esc(p.title)}</h3><p>${esc(p.about)}</p>${us.map(unitBox).join('')}<div class="les"><div><b>Checkpoint</b><p class="cue">${P.done[`check.${p.id}`] ? 'Passed' : 'A mix of everything in this part'}</p></div><button class="quiet" data-to="check/${p.id}">Start</button></div></section>` : ''; }).join('')}
    <section><h3><a href="town/">Outside</a></h3><p>Your flat, the yard and the whole district. Practise on real people.</p></section>
    <section><h3><a href="video/index.html">Everyday scenes</a></h3><p>Coffee, the bus, the doctor, dinner at Baba Nina's. Press play and listen: they run on one after another.</p></section>`;
  box.querySelectorAll('[data-to]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); box.close(); const to = '#' + b.dataset.to; if (location.hash === to) route(); else location.hash = to; }; });
  $('#menuX').onclick = () => box.close(); box.onclick = (e) => { if (e.target === box) box.close(); }; box.showModal();
}
$('#menuBtn').onclick = menu;
function route() {
  let [id, k, card] = location.hash.slice(1).split('/'); if (id === 'check') { cur = null; warmUp(true); return void checkpoint(k); } if (id === 'review') { cur = null; warmUp(true); return void words(null, 0, true); }
  const m = cur = mods.find((x) => x.id === id) || null; warmUp(m && /^(t\d|w\d|review|line|talk|tutor)$/.test(k || '')); if (!m) return map(); const n = Number((k || '')[1]); const one = k === 'line' && m.cards.find((c) => c.id === card);
  if (one) words(m, 0, false, one); else if (/^t\d$/.test(k) && m.teach?.[n - 1]) teach(m, n - 1); else if (/^w\d$/.test(k) && SETS(m)[n - 1]) words(m, n); else ({ review: () => words(m, 0, true), talk: () => talk(m), story: () => m.story && watch(m, 'story'), deep: () => m.deep && watch(m, 'deep'), read: () => m.read && read(m), write: () => write(m), tutor: () => tutor(m) }[k] || (() => home(m)))();
}
/** the microphone and the speech engine wake up only for lessons that need them */
function warmUp() {} function warmUpAtHome(on) { if (on) { fetch('/api/engine').catch(() => {}); import('./ear.js').then((x) => { ear ||= new x.Ear(); ear.ready(); }); } else ear?.close(); }
function theme(t) { document.documentElement.dataset.theme = t; $('#theme').textContent = t === 'dark' ? 'Light' : 'Dark'; }
theme(localStorage.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')); $('#theme').onclick = () => { localStorage.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; theme(localStorage.theme); };
(async () => { const d = await (await fetch('/api/modules')).json(); mods = d.modules; course = d.course; audioIndex = d.audio; P = { xp: 0, todayXp: 0, streak: 0, day: '', combo: 0, cards: {}, done: {}, ...(await (await fetch('/api/progress')).json()) }; if (P.day && P.day < today(new Date(Date.now() - 864e5))) P.streak = 0; stats(); addEventListener('hashchange', route); route(); })();
