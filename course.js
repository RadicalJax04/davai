'use strict';
// The course around the lessons: the map, foundation lessons, episodes, reading, checkpoints. app.js holds the lines, scenes, writing and Dasha.
let course;
const LETTERS = 'йцукенгшщзхъфывапролджэячсмитьбюё';
const LATIN = { a: 'а', b: 'б', v: 'в', w: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', j: 'й', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', u: 'у', f: 'ф', h: 'х', x: 'х', c: 'ц', y: 'ы', q: 'я' };
const shuffle = (a) => pickSome(a, a.length);
const bare = (s) => plain(s).toLowerCase().replace(/[^а-яё-]/g, '');
const unit = (id) => mods.find((m) => m.id === id);
const spoken = (s) => s.replace(/<[^>]+>/g, '');

// ---------- what a unit is made of ----------
const SETS = (m) => { const n = Math.max(1, (m.teach || []).length); const size = Math.ceil(m.cards.length / n); return Array.from({ length: n }, (_, i) => m.cards.slice(i * size, (i + 1) * size)); };
function STEPS(m) {
  const out = []; const sets = SETS(m); (m.teach || []).forEach((t, i) => { out.push([`t${i + 1}`, t.title, 'Foundation', `${t.steps.length} short steps`]); out.push([`w${i + 1}`, `Lines, part ${i + 1}`, 'Lines', `${sets[i].length} lines`]); });
  if (!out.length) out.push(['w1', 'Learn the lines', 'Lines', `${m.cards.length} lines`]);
  out.push(['talk', m.scene.title, 'Scene', 'Watch it, answer out loud, then play your part']); if (m.story) out.push(['story', m.story.title, 'Episode', `${m.story.lines.length} lines, then questions`]);
  if (m.read) out.push(['read', m.read.title, 'Reading', { chat: 'A group chat', note: 'A note', sign: 'Signs', menu: 'A menu', letter: 'A letter' }[m.read.kind] || 'Read it']); out.push(['write', 'Pen and paper', 'Writing', `${m.write.length} to write by hand`]);
  if (m.deep) out.push(['deep', m.deep.title, 'Deep end', 'Full speed, no English. Catch the gist']);  return out;
}
const left = (m) => STEPS(m).filter(([k]) => !done(m, k)); const nextUp = () => { const m = mods.find((x) => left(x).length); return m && [m, left(m)[0]]; };

// ---------- the map ----------
function map() {
  const n = nextUp(); const d = dueAll().length; const total = mods.flatMap(STEPS).length; const got = mods.reduce((a, m) => a + STEPS(m).length - left(m).length, 0);
  screen(`<section class="split"><div><h1>${got ? 'Welcome back' : 'Start here'}</h1>${n ? `<p>Next: <b>${esc(n[1][1])}</b>, in unit ${mods.indexOf(n[0]) + 1}, ${esc(n[0].title)}.</p><div class="row left"><button data-to="${n[0].id}/${n[1][0]}">${got ? 'Carry on' : 'Begin'}</button>${d ? `<button class="quiet" data-to="review">Review ${d} ${d === 1 ? 'line' : 'lines'}</button>` : ''}</div>` : '<p>You have done all of it. Go and live there.</p>'}<p class="cue">${got} of ${total} lessons done</p></div><a class="stage out" href="town/" aria-label="Go outside">${drawScene(null)}<span>Go outside: talk to people for real</span></a></section>
  ${course.parts.map((p, i) => { const us = p.units.map(unit).filter(Boolean); if (!us.length) return ''; const ok = P.done[`check.${p.id}`]; return `<section class="part"><div class="phead"><span class="n">${i + 1}</span><div><h2>${esc(p.title)}</h2><p>${esc(p.about)}</p></div></div><ol class="units">${us.map((m) => { const s = STEPS(m); const k = s.length - left(m).length; return `<li><a href="#${m.id}"><span class="n">${mods.indexOf(m) + 1}</span><span><b>${esc(m.title)}</b><small>${esc(m.goal)}</small></span><span class="prog" aria-label="${k} of ${s.length} lessons done"><i style="width:${(100 * k) / s.length}%"></i></span></a></li>`; }).join('')}</ol><div class="check"><p><b>By the end:</b> ${esc(p.can)}</p><button class="${ok ? 'quiet' : ''}" data-to="check/${p.id}">${ok ? 'Checkpoint again' : 'Checkpoint'}</button></div></section>`; }).join('')}`);
  hook();
}
const hook = () => app.querySelectorAll('[data-to]').forEach((b) => { b.onclick = () => { const to = '#' + b.dataset.to; if (location.hash === to) route(); else location.hash = to; }; });
function home(m) {
  const d = due(m).length; const s = STEPS(m); const nx = left(m)[0]; const i = mods.indexOf(m);
  screen(`<section class="split"><div><p class="cue"><a href="#">The course</a> · unit ${i + 1} of ${course.units.length}</p><h1>${esc(m.title)}</h1><p>${esc(m.goal)}</p><div class="row left">${nx ? `<button data-to="${m.id}/${nx[0]}">${nx === s[0] ? 'Start' : 'Carry on'}</button>` : ''}${d ? `<button class="quiet" data-to="${m.id}/review">Review ${d} ${d === 1 ? 'line' : 'lines'}</button>` : ''}</div></div><div class="note"><h2>What you learn here</h2><ul>${(m.grammar || []).map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div></section>
  <ol class="path">${s.map(([k, t, kind, sub], j) => `<li><span class="n">${j + 1}</span><div><h2>${esc(t)}</h2><p>${esc(kind)} · ${esc(sub)}</p></div><button data-to="${m.id}/${k}" class="${done(m, k) || s[j] !== nx ? 'quiet' : ''}">${done(m, k) ? 'Again' : 'Start'}</button></li>`).join('')}</ol>`); hook();
}

// ---------- a question, of any kind ----------
/** shows step s and resolves true or false; box holds the answer area */
function question(s, bar, others = []) {
  return new Promise((ok) => {
    const cue = { pick: 'Which one?', hear: 'What did you hear?', fill: 'Which word fits?', build: 'Put it together', say: 'Say it out loud', type: 'Write it in Russian letters' }[s.q]; const audio = s.q === 'fill' ? s.ru.replace('___', plain(s.a[0]).trim() && s.a[0]) : s.ru;
    const my = screen(`${bar}<div class="drill"><div class="cue">${cue}</div>${s.q === 'fill' ? `<div class="big ru" lang="ru">${esc(s.ru).replace('___', '<span class="gap">&nbsp;</span>')}</div><div class="cue">${esc(s.en)}</div>` : s.q === 'hear' ? '<div class="big ear" aria-hidden="true">♪</div>' : `<div class="big">${esc(s.ask || s.en)}</div>${s.q === 'pick' && s.ru ? `<div class="big ru" lang="ru">${esc(s.ru)}</div>` : ''}`}<div id="ans"></div><div class="heard" id="heard" aria-live="polite"></div><div class="row" id="row"></div></div>`);
    const row = $('#row'); const heard = $('#heard'); let tries = 0; let over = false;
    const button = (label, f, cls = 'quiet') => { const b = document.createElement('button'); b.className = cls; b.innerHTML = /[а-яё]/i.test(label) ? `<span class="ru" lang="ru">${esc(label)}</span>` : esc(label); b.onclick = () => f(b); row.append(b); return b; };
    const end = async (good, right) => { if (over || my !== run) return; over = true; P.combo = good ? P.combo + 1 : 0; if (good) xp(6); else save();
      if (s.q === 'fill') { const g = $('.gap'); g.textContent = s.a[0]; g.className = 'gap ' + (good ? 'good' : 'bad'); } else if (s.ru) $('#ans').innerHTML = `<div class="big ru" lang="ru">${esc(s.ru)}</div>${s.q === 'hear' ? `<div class="cue">${esc(s.a[0])}</div>` : ''}`;
      heard.innerHTML = `<span class="${good ? 'good' : 'bad'}">${good ? 'Да!' : 'Не.'}</span> ${good ? '' : esc(right || '')} ${s.why ? esc(s.why) : ''}`; row.innerHTML = ''; if (audio) button('Hear it', () => play('dasha', audio)); const b = button('Next', () => ok(good), ''); b.focus(); if (audio) play('dasha', audio); };
    if (/pick|hear|fill/.test(s.q)) { if (s.q === 'hear') { play('dasha', s.ru); button('Hear it again', () => play('dasha', s.ru)); button('Slower', () => play('dasha', s.ru, 0.7)); row.insertAdjacentHTML('beforeend', '<i class="brk"></i>'); } for (const o of shuffle(s.a)) button(o, () => end(o === s.a[0], `It's "${s.a[0]}".`)); return; }
    if (s.q === 'build') { const want = s.ru.split(/\s+/).map((w) => [w, bare(w)]).filter((w) => w[1]); const extra = pickSome([...new Set(others.flatMap((x) => x.split(/\s+/)).map(bare))].filter((x) => x && !want.some((w) => w[1] === x)), 2); const got = []; const line = () => { $('#ans').innerHTML = `<div class="big ru" lang="ru">${esc(got.map((b) => b.textContent).join(' ')) || '&nbsp;'}</div>`; }; line();
      for (const w of shuffle([...want.map((x) => x[1]), ...extra])) button(w, (b) => { if (got.includes(b)) got.splice(got.indexOf(b), 1); else got.push(b); b.classList.toggle('used', got.includes(b)); line(); if (got.length === want.length) end(got.every((x, i) => x.textContent === want[i][1]), 'This is the order:'); }); return; }
    if (s.q === 'type') { const f = document.createElement('input'); f.lang = 'ru'; f.autocapitalize = 'off'; f.autocomplete = 'off'; f.spellcheck = false; f.setAttribute('aria-label', 'Your answer in Russian letters'); $('#ans').append(f); const put = (c) => { const [a, b] = [f.selectionStart, f.selectionEnd]; f.value = f.value.slice(0, a) + c + f.value.slice(b); f.focus(); f.setSelectionRange(a + c.length, a + c.length); };
      f.onbeforeinput = (e) => { if (e.data && LATIN[e.data.toLowerCase()] && e.data.length === 1) { e.preventDefault(); put(LATIN[e.data.toLowerCase()]); } }; const key = document.createElement('div'); key.className = 'keys'; key.innerHTML = [...LETTERS].map((c) => `<button type="button" class="quiet" lang="ru">${c}</button>`).join('') + '<button type="button" class="quiet sp">space</button><button type="button" class="quiet bs">delete</button>'; $('#ans').append(key); key.onpointerdown = (e) => e.preventDefault();
      key.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.matches('.bs')) { const a = f.selectionStart; if (a) { f.value = f.value.slice(0, a - 1) + f.value.slice(a); f.setSelectionRange(a - 1, a - 1); } } else put(b.matches('.sp') ? ' ' : b.textContent); };
      const same = (x) => plain(x).toLowerCase().replace(/ё/g, 'е').replace(/[^а-я ]/g, ' ').replace(/ +/g, ' ').trim(); const go = () => { if (over) return; if (!same(f.value)) return; if (same(f.value) === same(s.ru)) return end(true); if (++tries > 1) return end(false, `You wrote ${f.value}.`); heard.textContent = 'Почти. Look at it again.'; }; f.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; button('Check', go, ''); button('Hear it', () => play('dasha', s.ru)); button('Show me', () => end(false)); heard.textContent = 'Click the letters, or type: k gives к, d gives д.'; f.focus(); return; }
    known = [...new Set([s.ru, ...others].map(plain))]; heard.textContent = 'Say it out loud, then press the button.';
    row.append(micButton('Say it', (t) => { if (my !== run || over) return; if (!t) { heard.textContent = "I didn't hear anything. Try again."; return; } if (said(t, s.ru, others) || fits(s.ru)) return end(true); if (++tries > 1) return end(false, `I heard: ${t}.`); heard.innerHTML = `<span class="bad">Почти.</span> I heard: ${esc(t)}. One more go.`; }, (e) => { heard.textContent = e; })); button('Show me', () => end(false)); button('I said it right', () => end(true));
  });
}

// ---------- a foundation lesson ----------
async function teach(m, i) {
  const t = m.teach[i]; const steps = t.steps.slice(); const back = new Set(); const pool = t.steps.filter((s) => s.ru && s.q !== 'fill').map((s) => s.ru); const page = 1;
  for (let at = 0; at < steps.length; at++) {
    const s = steps[at]; const bar = `<div class="bar"><i style="width:${(100 * at) / steps.length}%"></i></div>`;
    if (s.q) { const my = question(s, bar, pool); const r0 = run; const good = await my; if (run !== r0) return; if (!good && !back.has(s)) { back.add(s); steps.splice(Math.min(steps.length, at + 5), 0, s); } continue; }
    const my = screen(`${bar}<div class="teach">${at ? '' : `<h1>${esc(t.title)}</h1>`}<p class="lead">${esc(s.say)}</p>${s.show ? `<div class="show">${s.show.map(([ru, en], j) => `<button class="word" data-i="${j}"><span class="ru" lang="ru">${esc(ru)}</span><small>${esc(en)}</small></button>`).join('')}</div>` : ''}${s.table ? `<div class="note"><table>${s.table.map((r) => `<tr>${r.map((x) => `<td${/[а-яё]/i.test(x) ? ' class="ru" lang="ru"' : ''}>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}<div class="row left"><button id="next">${steps[at + 1] ? 'Next' : 'Done'}</button><button class="quiet" id="again">Read it to me again</button></div></div>`);
    const tell = async () => { await play('guide', s.say); for (const [j, x] of (s.show || []).entries()) { if (my !== run) return; const b = app.querySelector(`[data-i="${j}"]`); b?.classList.add('on'); await play('dasha', x[0]); b?.classList.remove('on'); if (my === run) await sleep(200); } };
    app.querySelectorAll('.word').forEach((b) => { b.onclick = () => play('dasha', s.show[b.dataset.i][0]); }); $('#again').onclick = tell; tell(); $('#next').focus({ preventScroll: true }); await new Promise((r) => { $('#next').onclick = r; }); if (my !== run) return;
  }
  void page; finish(m, `t${i + 1}`, 80);
}

// ---------- watching: the 3D set, or the drawn café when it can't run ----------
/** puts a set on the page; line(i) acts out one line and resolves when it has been said */
async function filmSet(box, v, m, kind) {
  const f = document.createElement('iframe'); f.className = 'film'; f.title = v.title || 'Scene'; f.allow = 'autoplay'; f.src = `town/film.html?u=${m.id}&k=${kind}`; box.innerHTML = ''; box.append(f); const wait = document.createElement('div'); wait.className = 'loading'; wait.textContent = 'Setting the scene…'; box.append(wait);
  const w = await new Promise((r) => { const t0 = Date.now(); const k = setInterval(() => { const x = f.contentWindow?.film; if (!f.isConnected || x?.failed || Date.now() - t0 > 60000) { clearInterval(k); r(null); } else if (x?.ready) { clearInterval(k); r(x); } }, 150); }); wait.remove();
  if (!w) { if (box.isConnected) box.innerHTML = drawScene(null); return { act: (l) => { if (box.isConnected) box.innerHTML = drawScene(l?.who || null); }, hush() {}, drawn: true }; } return { act: (l, secs) => w.act(l, secs), hush: () => w.hush(), drawn: false };
}
async function watch(m, k) {
  const v = m[k]; const deep = k === 'deep'; const my = screen(`<div class="wide"><p class="cue">${deep ? 'The deep end' : 'Episode'} · ${esc(m.title)}</p><h1>${esc(v.title)}</h1><p>${esc(v.before)}${deep ? ' They talk at full speed and nobody translates. Don\'t chase words. Work out what is going on.' : ''}</p><div class="stage cinema" id="stage"></div><div class="subs" id="subs" aria-live="polite"></div><div class="row" id="row"></div></div>`); const live = () => my === run; const row = $('#row'); const subs = $('#subs');
  const set = await filmSet($('#stage'), v, m, k); if (!live()) return; let show = deep ? 'none' : localStorage.subs || 'both'; let stop = false; let at = 0;
  const btn = (label, f, cls = 'quiet') => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = () => f(b); row.append(b); return b; };
  const roll = (rate = 1, from = 0) => new Promise((ok) => { (async () => { stop = false; row.innerHTML = ''; const p = btn('Pause', (b) => { stop = !stop; b.textContent = stop ? 'Carry on' : 'Pause'; if (!stop) go(); }); btn('Back a line', () => { at = Math.max(0, at - 2); if (stop) { stop = false; p.textContent = 'Pause'; go(); } else { player.pause(); player.dispatchEvent(new Event('stop')); } }); if (!deep || rate < 1) for (const [id, label] of [['both', 'Russian and English'], ['ru', 'Russian only'], ['none', 'No subtitles']]) { const b = btn(label, () => { show = localStorage.subs = id; row.querySelectorAll('[data-s]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.s === id)); }); b.dataset.s = id; b.setAttribute('aria-pressed', show === id); }
    let going = false; at = from; async function go() { if (going) return; going = true; while (at < v.lines.length && live() && !stop) { const l = v.lines[at++]; subs.innerHTML = show === 'none' ? '' : `<small>${esc(NAME[l.who] || '')}</small><div class="ru" lang="ru">${esc(l.ru)}</div>${show === 'both' ? `<div>${esc(l.en)}</div>` : ''}`; set.act(l); await play(l.who, l.ru, rate); if (live()) { set.hush(); await sleep(deep ? 160 : 380); } } going = false; if (!live()) return ok(false); if (at >= v.lines.length && !stop) ok(true); } go(); })(); });
  btn('Play', () => {}, ''); await new Promise((r) => { row.firstChild.onclick = r; }); if (!(await roll())) return; if (deep) { row.innerHTML = ''; subs.innerHTML = '<div class="big">Once more, then questions.</div>'; await sleep(1200); if (!live() || !(await roll())) return; }
  subs.innerHTML = '<div class="big">What happened?</div>'; row.innerHTML = ''; let right = 0;
  for (const q of v.questions) { subs.innerHTML = `<div class="big">${esc(q.ask)}</div><div class="heard" id="heard"></div>`; row.innerHTML = ''; const good = await new Promise((r) => { for (const a of shuffle(q.a)) btn(a, () => r(a === q.a[0])); }); if (!live()) return; if (good) { right++; xp(12); } P.combo = good ? P.combo + 1 : 0; $('#heard').innerHTML = good ? '<span class="good">Да!</span>' : `<span class="bad">Не.</span> ${esc(q.a[0])}`; row.innerHTML = ''; const b = btn('Next', () => {}, ''); b.focus(); await new Promise((r) => { b.onclick = r; }); if (!live()) return; }
  subs.innerHTML = `<div class="big">${right} of ${v.questions.length}</div>`; row.innerHTML = ''; btn('Done', () => finish(m, k, 120), ''); btn(deep ? 'Watch it with the words, slower' : 'Watch again', async () => { const h = [...row.children]; if (deep) show = 'both'; if (await roll(deep ? 0.85 : 1)) { row.replaceChildren(...h); } });
  $('.wide').insertAdjacentHTML('beforeend', `<details class="script"><summary>Read the whole thing</summary><ul>${v.lines.map((l, i) => `<li><button class="line" data-l="${i}"><span><b>${esc(NAME[l.who] || '')}</b> <span class="ru" lang="ru">${esc(l.ru)}</span><small>${esc(l.en)}</small></span></button></li>`).join('')}</ul></details>`); app.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { const l = v.lines[b.dataset.l]; play(l.who, l.ru, 0.85); }; });
}
const NAME = { you: 'You', dasha: 'Dasha', galya: 'Galya', bear: 'Misha', lyosha: 'Lyosha', rustam: 'Rustam', nina: 'Baba Nina', tolya: 'Tolya', vika: 'Vika', arkady: 'Arkady Lvovich', igor: 'Igor', kostya: 'Kostya', woman: 'A woman', man: 'A man', driver: 'The driver', doctor: 'The doctor', clerk: 'The clerk', landlord: 'The landlord', guard: 'The guard', kid: 'A kid', lenin: 'Lenin' };

// ---------- reading ----------
async function read(m) {
  const v = m.read; const my = screen(`<div class="wide"><p class="cue">Reading · ${esc(m.title)}</p><h1>${esc(v.title)}</h1><p>Read it in Russian first. Press a line for the English.</p><div class="paper ${v.kind}">${v.lines.map((l, i) => `<button class="bit${l.who === 'you' ? ' mine' : ''}" data-i="${i}">${v.kind === 'chat' ? `<small>${esc(NAME[l.who] || l.who || '')}</small>` : ''}<span class="ru" lang="ru">${esc(l.ru)}</span><span class="en" hidden>${esc(l.en)}</span></button>`).join('')}</div><div class="row left"><button id="go">Questions</button></div></div>`);
  app.querySelectorAll('.bit').forEach((b) => { b.onclick = () => { const e = $('.en', b); e.hidden = !e.hidden; }; }); await new Promise((r) => { $('#go').onclick = r; }); if (my !== run) return; const bar = (i) => `<div class="bar"><i style="width:${(100 * i) / v.questions.length}%"></i></div><div class="paper small ${v.kind}">${v.lines.map((l) => `<div class="bit${l.who === 'you' ? ' mine' : ''}">${v.kind === 'chat' ? `<small>${esc(NAME[l.who] || l.who || '')}</small>` : ''}<span class="ru" lang="ru">${esc(l.ru)}</span></div>`).join('')}</div>`;
  for (const [i, q] of v.questions.entries()) { const p = question({ q: 'pick', ask: q.ask, a: q.a }, bar(i)); const r = run; await p; if (run !== r) return; } finish(m, 'read', 70);
}

// ---------- checkpoint: a mix from the whole part, then what to go back to ----------
async function checkpoint(id) {
  const p = course.parts.find((x) => x.id === id) || course.parts[0]; const us = p.units.map(unit).filter(Boolean); const per = Math.max(3, Math.ceil(36 / us.length)); const list = [];
  for (const m of us) { const qs = (m.teach || []).flatMap((t) => t.steps.filter((s) => s.q)); const some = [...pickSome(qs, per - 1), ...pickSome(m.cards.filter((c) => c.p.length > 1), Math.max(1, per - qs.length)).map((c) => ({ q: Math.random() < 0.6 ? 'say' : 'build', en: c.en, ru: full(c) }))]; some.forEach((s) => list.push([m, s])); }
  const my0 = screen(`<div class="teach"><p class="cue">Checkpoint</p><h1>${esc(p.title)}</h1><p class="lead">${list.length} questions from everything in this part. Nobody is timing you. At the end you see which units to go back to.</p><p>${esc(p.can)}</p><div class="row left"><button id="go">Go</button></div></div>`); await new Promise((r) => { $('#go').onclick = r; }); if (my0 !== run) return;
  const miss = new Map(); let ok = 0; const q = shuffle(list); for (const [i, [m, s]] of q.entries()) { const w = question(s, `<div class="bar"><i style="width:${(100 * i) / q.length}%"></i></div>`, m.cards.map(full)); const r = run; const good = await w; if (run !== r) return; if (good) ok++; else miss.set(m, (miss.get(m) || 0) + 1); }
  const share = ok / q.length; if (share >= 0.8) { P.done[`check.${p.id}`] = today(); xp(400); } else save(); const weak = [...miss].sort((a, b) => b[1] - a[1]).slice(0, 3);
  screen(`<div class="teach"><p class="cue">${esc(p.title)}</p><h1>${ok} of ${q.length}</h1><p class="lead">${share >= 0.8 ? 'Solid. The next part builds on this.' : 'Not solid yet. The next part leans on this, so go back over the units below first.'}</p>${weak.length ? `<h2>Go back over</h2><ol class="units">${weak.map(([m, n]) => `<li><a href="#${m.id}"><span class="n">${mods.indexOf(m) + 1}</span><span><b>${esc(m.title)}</b><small>${n} missed</small></span></a></li>`).join('')}</ol>` : ''}<div class="row left"><button data-to="">Back to the course</button></div></div>`); hook();
}
