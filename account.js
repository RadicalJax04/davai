// Accounts for the web page: a name and a password, and your lessons, game and what people remember of you follow you to any browser.
// Kept in Firebase (sign-in: Identity Toolkit, storage: Firestore, one document per person). Without account.json there are no accounts and nothing here runs.
// Everything still lives in this browser first; what changed is sent up now and then, and fetched when a page opens.
window.ACCOUNT = null;
{
  const base = new URL(document.currentScript?.dataset.base || './', location.href); const ME = 'davai.account'; const HELD = 'davai.held'; const SKIP = 'davai.noaccount'; const MIND = 'davai.mind:';
  const mine = (k) => ['davai.progress', 'town.save', 'sim'].includes(k) || (k.startsWith(MIND) && !k.endsWith('.tmp'));
  const read = (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }; const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const keys = () => { const a = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (mine(k)) a.push(k); } return a; };
  const all = () => Object.fromEntries(keys().map((k) => [k, localStorage.getItem(k)])); const wipe = () => keys().forEach((k) => localStorage.removeItem(k));
  const mark = (s) => { let a = 5381; let b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${s.length}`; };
  const marks = (d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, mark(v)]));

  // ---------- two copies into one ----------
  const at = (c) => (c.due || 0) - (c.days || 0) * 864e5; // when a line was last answered
  /** nothing learnt is ever lost: `b` is the copy that decides the small things */
  const progress = (a, b) => {
    a ||= {}; b ||= {}; const cards = { ...a.cards }; for (const [k, c] of Object.entries(b.cards || {})) if (!cards[k] || at(c) >= at(cards[k])) cards[k] = c;
    const late = (a.day || '') > (b.day || '') ? a : b; const same = a.day === b.day; return { ...a, ...b, cards, done: { ...b.done, ...a.done }, xp: Math.max(a.xp || 0, b.xp || 0), day: late.day || '', todayXp: same ? Math.max(a.todayXp || 0, b.todayXp || 0) : late.todayXp || 0, streak: same ? Math.max(a.streak || 0, b.streak || 0) : late.streak || 0 };
  };
  const both = (a, b) => { try { return JSON.stringify(progress(JSON.parse(a), JSON.parse(b))); } catch { return b; } };
  /** base: the marks of what both sides last agreed on; ours wins when both changed, unless this browser's things belonged to nobody */
  const join = (here, there, was, ours) => { const out = {}; for (const k of new Set([...Object.keys(here), ...Object.keys(there)])) { const a = here[k]; const b = there[k]; if (a === undefined) out[k] = b; else if (b === undefined || a === b) out[k] = a; else if (k === 'davai.progress') out[k] = ours ? both(b, a) : both(a, b); else out[k] = was[k] === mark(a) ? b : was[k] === mark(b) || ours ? a : b; } return out; };

  // ---------- Firebase ----------
  let C; let token = null; let until = 0;
  const WORDS = { EMAIL_EXISTS: 'Somebody already has that name. Pick another one, or sign in.', INVALID_LOGIN_CREDENTIALS: 'That name and password do not go together.', INVALID_PASSWORD: 'That name and password do not go together.', EMAIL_NOT_FOUND: 'That name and password do not go together.', WEAK_PASSWORD: 'The password needs at least 6 characters.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes.', USER_DISABLED: 'This account is switched off.', OPERATION_NOT_ALLOWED: 'Signing in with a password is not switched on in Firebase yet.', ADMIN_ONLY_OPERATION: 'New accounts are switched off.' };
  const oops = (code, status) => Object.assign(new Error(WORDS[code] || `The sign-in service said no (${code || status}).`), { code, status });
  const go = async (url, o = {}) => { let r; try { r = await fetch(url, { ...o, signal: AbortSignal.timeout(12000) }); } catch { throw Object.assign(new Error('No connection to the sign-in service. Try again in a moment.'), { offline: true }); } const j = await r.json().catch(() => ({})); if (!r.ok) throw oops(String(j.error?.message || j.error?.status || '').split(' ')[0], r.status); return j; };
  const json = (b) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const auth = (what, b) => go(`${C.auth || 'https://identitytoolkit.googleapis.com'}/v1/accounts:${what}?key=${C.apiKey}`, json({ ...b, returnSecureToken: true }));
  const tidy = (n) => n.normalize('NFC').trim().replace(/\s+/g, ' '); // Firebase wants an address, so a name becomes a made-up one that no mail can reach
  const address = (n) => { const s = tidy(n).toLowerCase(); return `${/^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/.test(s) ? s : 'x.' + [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('')}@davai.example`; };
  const bearer = async () => {
    if (token && Date.now() < until) return token; const me = read(ME); if (!me) throw oops('SIGNED_OUT');
    const j = await go(`${C.token || 'https://securetoken.googleapis.com'}/v1/token?key=${C.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: me.refresh }) });
    token = j.id_token; until = Date.now() + (Number(j.expires_in) - 120) * 1000; if (j.refresh_token !== me.refresh && read(ME)?.uid === me.uid) write(ME, { ...read(ME), refresh: j.refresh_token }); return token;
  };
  const doc = () => `${C.store || 'https://firestore.googleapis.com'}/v1/projects/${C.projectId}/databases/(default)/documents/people/${read(ME).uid}`;
  const squeeze = async (s, S) => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(S)).arrayBuffer());
  const pack = async (d) => { const u = await squeeze(JSON.stringify(d), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const unpack = async (s) => JSON.parse(new TextDecoder().decode(await squeeze(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), new DecompressionStream('gzip'))));
  const down = async () => { try { const j = await go(doc(), { headers: { Authorization: `Bearer ${await bearer()}` } }); return { data: await unpack(j.fields.data.bytesValue), at: j.updateTime, name: j.fields.name?.stringValue }; } catch (e) { if (e.status === 404) return { data: {}, at: null }; throw e; } };
  const up = async (d, was) => { const data = await pack(d); if (data.length > 1.3e6) throw new Error('There is too much to save online.'); return (await go(`${doc()}?currentDocument.${was ? `updateTime=${encodeURIComponent(was)}` : 'exists=false'}`, { method: 'PATCH', headers: { Authorization: `Bearer ${await bearer()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { data: { bytesValue: data }, name: { stringValue: read(ME).name } } }) })).updateTime; };

  // ---------- keeping the two the same ----------
  let gone = false; let state = 'saved'; const lock = (f) => (navigator.locks ? navigator.locks.request('davai-account', f) : f());
  const put = (d) => { for (const [k, v] of Object.entries(d)) if (localStorage.getItem(k) !== v) localStorage.setItem(k, v); };
  /** first: a page has just opened, so what others saved comes down as well */
  const sync = (first = false) => lock(async () => {
    const me = read(ME); if (!me || gone) return; let here = all(); const was = me.base || {}; const dirty = Object.keys(here).some((k) => was[k] !== mark(here[k])); if (!first && !dirty) return;
    for (let i = 0; i < 4; i++) {
      let there; if (first || i || !me.at) { there = await down(); here = all(); const one = join(here, there.data, was, !me.fresh); if (gone || read(ME)?.uid !== me.uid) return; put(one); here = one; me.at = there.at; if (there.name) write(ME, { ...read(ME), name: there.name }); }
      const same = there && Object.keys(here).every((k) => there.data[k] === here[k]); if (same && !there.at && !Object.keys(here).length) { write(ME, { ...read(ME), fresh: false }); return; }
      try { const t = same ? there.at : await up(here, me.at); if (gone || read(ME)?.uid !== me.uid) return; write(ME, { ...read(ME), at: t, base: marks(here), fresh: false }); return; } catch (e) { if (![400, 404, 409, 412].includes(e.status) || i === 3 || /INVALID|EXPIRED|USER/.test(e.code)) throw e; me.at = null; } // somebody saved in between: look again
    }
  });
  const save = async () => { if (!read(ME) || gone) return true; try { await sync(); state = 'saved'; } catch (e) { state = dead(e) ? 'out' : 'waiting'; } show(); return state === 'saved'; };
  const dead = (e) => /TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN|SIGNED_OUT/.test(e.code || '');

  // ---------- signing in and out ----------
  async function enter(isNew, name, password, bring) {
    const j = await auth(isNew ? 'signUp' : 'signInWithPassword', { email: address(name), password }); const old = read(ME); const held = read(HELD, {}); const owner = old?.uid || held.owner || '';
    if (owner !== j.localId) { // this browser's things are somebody else's, or nobody's yet
      if (owner || !bring) { const h = all(); if (Object.keys(h).length) held[owner || 'nobody'] = { data: h, base: old?.base || held.base || {} }; wipe(); }
      const back = held[j.localId]; if (back) { put(back.data); delete held[j.localId]; }
      token = j.idToken; until = Date.now() + (Number(j.expiresIn) - 120) * 1000; write(ME, { uid: j.localId, name: tidy(name), refresh: j.refreshToken, base: back?.base || {}, at: null, fresh: !back });
    } else { token = j.idToken; until = Date.now() + (Number(j.expiresIn) - 120) * 1000; write(ME, { ...old, base: old?.base || held.base || {}, uid: j.localId, name: tidy(name), refresh: j.refreshToken, at: null, fresh: false }); }
    delete held.owner; delete held.base; write(HELD, held); localStorage.removeItem(SKIP); state = 'saved'; await sync(true);
  }
  async function leave() { if (!(await save())) return state === 'out' ? expire() : alert('Your last bit of progress is not saved online yet. Get back online, wait a moment, then sign out.'); gone = true; localStorage.removeItem(ME); wipe(); location.reload(); }
  /** the sign-in ran out: ask again, and keep what is here for the same person */
  function expire() { const me = read(ME); if (me) write(HELD, { ...read(HELD, {}), owner: me.uid, base: me.base || {} }); gone = true; keepHere = true; localStorage.removeItem(ME); location.reload(); }
  let keepHere = false; const other = read(ME)?.uid || ''; // another tab signed out or changed people: this one must not write its old things back
  addEventListener('storage', (e) => { if (e.key === ME && (read(ME)?.uid || '') !== other && !gone && C) { gone = true; if (read(HELD, {}).owner) keepHere = true; location.reload(); } });
  addEventListener('pagehide', () => { if (gone && !keepHere && !read(ME)) wipe(); });

  const CSS = `#acct{position:fixed;inset:0;z-index:2147482000;overflow:auto;display:grid;grid-template-columns:1fr 1fr;color:var(--lk);background:var(--lg);font:19px/1.5 Inter,"Noto Sans",system-ui,sans-serif;--lg:#ECEDEF;--lk:#16181d;--ll:#8f97a8;--lr:#a8121f;--lc:#fff}
@media(prefers-color-scheme:dark){#acct{--lg:#14161b;--lk:#eceef2;--ll:#5a6377;--lr:#ff7a80;--lc:#21252e}}
#acct *{box-sizing:border-box}#acct .pic{background:#8b93a0 url(${new URL('lock.webp', base)}) center/cover;min-height:160px}#acct .in{align-self:center;padding:clamp(24px,5vw,90px)}#acct h1{font:700 clamp(34px,4vw,64px)/1.1 "Noto Serif","PT Serif",serif;margin:0 0 14px;color:var(--lr)}#acct p{margin:0 0 20px}
#acct form{display:grid;gap:18px}#acct label.f{display:grid;gap:6px;font-weight:600}#acct input:not([type=checkbox]){font:inherit;width:100%;padding:14px;border:1px solid var(--ll);border-radius:2px;background:var(--lc);color:var(--lk)}#acct .c{display:flex;gap:12px;align-items:center}#acct .c input{width:22px;height:22px;accent-color:#a8121f}
#acct .r{display:flex;flex-wrap:wrap;gap:18px}#acct button{font:600 18px/1.2 inherit;font-family:inherit;border-radius:2px;padding:14px 26px;cursor:pointer;border:1px solid var(--ll);background:var(--lc);color:var(--lk)}#acct .go{color:#fff;background:#a8121f;border-color:#a8121f;box-shadow:5px 5px 0 -1px var(--lg),5px 5px 0 0 var(--lr)}#acct button:disabled{opacity:.5}#acct :focus-visible{outline:3px solid #3f74d6;outline-offset:3px}#acct .msg:empty{visibility:hidden}#acct .msg{min-height:30px;margin:0;color:var(--lr);font-weight:600}
@media(max-width:800px){#acct{grid-template-columns:1fr;grid-template-rows:26vh auto}#acct .in{align-self:start}}
#who{display:flex;gap:14px;align-items:center;font-size:16px}#rmenu #who{margin-top:22px}#who button,#who span{white-space:nowrap}#who button{font-size:16px}`;
  const css = () => { if (document.getElementById('acctcss')) return; const s = document.createElement('style'); s.id = 'acctcss'; s.textContent = CSS; document.head.append(s); };
  const ask = (isNew = !read(HELD, {}).owner && !Object.keys(all()).length ? false : !read(HELD, {}).owner) => new Promise((ok) => {
    css(); document.getElementById('acct')?.remove(); const el = document.createElement('div'); el.id = 'acct'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Your account'); document.documentElement.append(el); for (const t of ['keydown', 'keyup', 'keypress']) el.addEventListener(t, (e) => e.stopPropagation());
    const $ = (s) => el.querySelector(s); const done = () => { el.remove(); ok(); }; let name = '';
    const page = (fresh) => {
      const lost = read(HELD, {}).owner; const has = !lost && Object.keys(all()).length > 0;
      el.innerHTML = `<div class="pic"></div><div class="in"><h1 lang="ru">${fresh ? 'Как тебя зовут?' : 'Кто там?'}</h1><p>${fresh ? "What's your name? Make an account, and your lessons and your game follow you to any computer or phone." : lost ? 'Who is it? Your sign-in ran out. Sign in again to carry on where you were.' : 'Who is it? Sign in to carry on where you were.'}</p><form><label class="f">Name<input id="an" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="24" required></label><label class="f">Password<input id="ap" type="password" autocomplete="${fresh ? 'new-password' : 'current-password'}" required></label>${fresh ? '<label class="f">The same password again<input id="ap2" type="password" autocomplete="new-password" required></label>' : ''}${has ? '<label class="c"><input type="checkbox" id="ab" checked>Bring along the progress already in this browser</label>' : ''}<p class="msg" role="status"></p><div class="r"><button class="go">${fresh ? 'Make my account' : 'Sign in'}</button><button type="button" id="as">${fresh ? 'I have an account' : 'Make a new account'}</button><button type="button" id="ax">Not now</button></div></form></div>`;
      $('#an').value = name; ($('#an').value ? $('#ap') : $('#an')).focus(); $('#as').onclick = () => { name = $('#an').value; page(!fresh); }; $('#ax').onclick = () => { localStorage.setItem(SKIP, '1'); done(); };
      $('form').onsubmit = async (e) => { e.preventDefault(); const say = (t) => { $('.msg').textContent = t; }; name = $('#an').value; const p = $('#ap').value; if (!tidy(name)) return say('Type a name.'); if ([...new TextEncoder().encode(tidy(name))].length > 30) return say('That name is too long.'); if (fresh && p.length < 6) return say(WORDS.WEAK_PASSWORD); if (fresh && p !== $('#ap2').value) return say('Those two passwords are different.');
        const b = [...el.querySelectorAll('button')]; b.forEach((x) => { x.disabled = true; }); say(fresh ? 'Making it…' : 'Signing in…'); try { await enter(fresh, name, p, $('#ab')?.checked ?? true); done(); } catch (x) { if (read(ME) && !dead(x)) { state = 'waiting'; done(); return; } say(x.message); b.forEach((y) => { y.disabled = false; }); $('#ap').select(); } };
    }; page(isNew);
  });
  function show() {
    const box = document.querySelector('#rmenu .col') || document.querySelector('header'); if (!box || !C) return; css(); let w = document.getElementById('who'); if (!w) { w = document.createElement('div'); w.id = 'who'; box.append(w); }
    const me = read(ME); w.replaceChildren(); const b = document.createElement('button'); b.className = 'quiet'; b.type = 'button';
    if (me) { const s = document.createElement('span'); s.textContent = me.name + (state === 'saved' ? '' : state === 'out' ? ', signed out by the service' : ', not saved online yet'); b.textContent = state === 'out' ? 'Sign in again' : 'Sign out'; b.onclick = () => { b.disabled = true; (state === 'out' ? Promise.resolve(expire()) : leave()).finally(() => { b.disabled = false; }); }; w.append(s, b); } else { b.textContent = 'Sign in'; b.onclick = () => ask().then(() => { if (read(ME)) location.reload(); }); w.append(b); }
  }

  const unlocked = window.OPEN || Promise.resolve(null);
  window.OPEN = (async () => {
    const said = await unlocked; try { const r = await fetch(new URL('account.json', base), { cache: 'no-cache' }); C = r.ok ? await r.json() : null; } catch { C = null; } if (!C?.apiKey) { C = null; return said; }
    window.ACCOUNT = { save, progress, get me() { return read(ME)?.name || null; }, enter, leave }; // progress: see web.js
    if (read(ME)) { try { await Promise.race([sync(true), new Promise((r, no) => setTimeout(() => no(new Error('slow')), 9000))]); } catch (e) { if (dead(e)) expire(); state = 'waiting'; } } else if (!localStorage.getItem(SKIP)) await ask();
    show(); setInterval(save, 20000); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); return said;
  })();
}
