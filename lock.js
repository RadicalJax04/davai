// The site's lock: password 1, a picture to put together, password 3, password 2. The three passwords together unscramble lock.json,
// which holds the key the characters run on and who they are. Made with tools/lock.mjs. Without lock.json the site is simply open.
// window.OPEN gives { key, people } once the site is unlocked, or null when it has no lock.
{
  const base = new URL(document.currentScript.dataset.base || './', location.href); const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); const te = new TextEncoder();
  const clean = (s) => s.normalize('NFC').trim();
  const keyFrom = async (words, part, rounds) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(part.salt), iterations: rounds }, await crypto.subtle.importKey('raw', te.encode(words.map(clean).join('\n')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const open = async (key, part) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(part.iv) }, key, bytes(part.data)));
  // This browser remembers the last step's key in a form that cannot be read out again, so you unlock once per device.
  const box = (mode, f) => new Promise((ok) => { let r; try { r = indexedDB.open('davai-lock', 1); } catch { return ok(null); } r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onerror = () => ok(null); r.onsuccess = () => { const t = r.result.transaction('k', mode); const q = f(t.objectStore('k')); t.oncomplete = () => { r.result.close(); ok(q.result); }; t.onerror = () => ok(null); }; });

  const CSS = `#lock{position:fixed;inset:0;z-index:2147483000;overflow:auto;display:grid;grid-template-columns:1fr 1fr;color:var(--lk);background:var(--lg);font:19px/1.5 Inter,"Noto Sans",system-ui,sans-serif;--lg:#ECEDEF;--lk:#16181d;--ld:#565d6b;--ll:#8f97a8;--lr:#a8121f;--lc:#fff}
@media(prefers-color-scheme:dark){#lock{--lg:#14161b;--lk:#eceef2;--ld:#a7aebd;--ll:#5a6377;--lr:#ff7a80;--lc:#21252e}}
#lock *{box-sizing:border-box}#lock .pic{background:#8b93a0 url(${new URL('lock.webp', base)}) center/cover;min-height:180px}#lock .in{align-self:center;padding:clamp(24px,5vw,90px);max-width:760px}#lock.puz{grid-template-columns:1fr}#lock.puz .pic{display:none}#lock.puz .in{max-width:none;width:100%;display:grid;grid-template-columns:minmax(240px,1fr) auto;grid-template-rows:1fr auto auto auto auto 1fr;column-gap:clamp(24px,4vw,72px);padding:clamp(16px,3vw,48px)}#lock.puz .steps{grid-row:2}#lock.puz h1{grid-row:3}#lock.puz p{grid-row:4}#lock.puz .msg{grid-row:5}
#lock h1{font:700 clamp(34px,4vw,64px)/1.1 "Noto Serif","PT Serif",serif;margin:0 0 14px;color:var(--lr)}#lock p{margin:0 0 20px;max-width:56ch}#lock form{display:flex;flex-wrap:wrap;gap:18px}
#lock input{flex:1 1 240px;min-width:0;font:inherit;padding:14px;border:1px solid var(--ll);border-radius:2px;background:var(--lc);color:var(--lk)}#lock .go{font:600 18px/1.2 Inter,"Noto Sans",sans-serif;color:#fff;background:#a8121f;border:0;border-radius:2px;padding:14px 26px;cursor:pointer;box-shadow:5px 5px 0 -1px var(--lg),5px 5px 0 0 var(--lr)}#lock .go:disabled{opacity:.5;cursor:default}#lock :focus-visible{outline:3px solid #3f74d6;outline-offset:3px}
#lock .msg{min-height:30px;margin:18px 0 0;color:var(--lr);font-weight:600}#lock .steps{display:flex;gap:8px;margin:0 0 30px;padding:0;list-style:none}#lock .steps li{height:6px;width:56px;background:var(--ll);opacity:.45}#lock .steps li.on{background:var(--lr);opacity:1}
#lock .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;grid-area:1/2/7/3;align-self:center;width:min(68vw,calc((100dvh - 90px)*16/9));aspect-ratio:16/9}#lock .grid button{border:0;border-radius:0;padding:0;cursor:pointer;background:url(${new URL('lock.webp', base)});background-size:400% 300%}#lock .grid button[aria-pressed=true]{outline:4px solid #ffd34d;outline-offset:-4px}#lock .grid.done{gap:0}
@media(max-width:800px){#lock{grid-template-columns:1fr;grid-template-rows:32vh auto}#lock.puz{grid-template-rows:auto}#lock.puz .in{display:block}#lock .grid{width:100%}#lock .in{align-self:start}}`;

  async function unlock(L) {
    const el = document.createElement('div'); el.id = 'lock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'This site is locked'); const css = document.createElement('style'); css.textContent = CSS; document.documentElement.append(css, el);
    for (const t of ['keydown', 'keyup', 'keypress']) el.addEventListener(t, (e) => e.stopPropagation()); // the game behind must not hear the typing
    const page = (n, title, text, inner) => { el.className = n === 1 ? 'puz' : ''; el.innerHTML = `<div class="pic"></div><div class="in"><ol class="steps" aria-label="Step ${n + 1} of 4">${[0, 1, 2, 3].map((i) => `<li class="${i <= n ? 'on' : ''}"></li>`).join('')}</ol><h1>${title}</h1><p>${text}</p>${inner}<p class="msg" role="status"></p></div>`; return (s) => el.querySelector(s); };
    const words = []; let last;
    const password = (n, title, text, part) => new Promise((ok) => {
      const $ = page(n, title, text, `<form><input type="password" aria-label="${title}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="go">Open</button></form>`); $('input').focus();
      $('form').onsubmit = async (e) => { e.preventDefault(); const w = $('input').value; if (!w.trim()) return; $('.go').disabled = true; $('.msg').textContent = 'Checking…'; await new Promise((r) => setTimeout(r, 30));
        try { const k = await keyFrom([...words, w], part, L.rounds); const said = await open(k, part); words.push(w); last = k; ok(said); } catch { $('.msg').textContent = "That's not it. Try again."; $('.go').disabled = false; $('input').select(); } };
    });
    const puzzle = () => new Promise((ok) => {
      const $ = page(1, 'Put the picture together', 'Pick two pieces to swap them.', '<div class="grid"></div>'); const g = $('.grid'); const at = [...Array(12).keys()]; // pieces 0 and 3 are both plain sky, so either may go in either corner
      do { for (let i = 11; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [at[i], at[j]] = [at[j], at[i]]; } } while (at.some((p, i) => p === i));
      let held = -1; const show = () => [...g.children].forEach((b, i) => { b.style.backgroundPosition = `${(at[i] % 4) * 100 / 3}% ${Math.floor(at[i] / 4) * 50}%`; b.setAttribute('aria-pressed', i === held); b.setAttribute('aria-label', `Place ${i + 1}, holding piece ${at[i] + 1}`); });
      g.innerHTML = '<button type="button"></button>'.repeat(12); [...g.children].forEach((b, i) => { b.onclick = () => { if (held < 0) held = i; else { [at[i], at[held]] = [at[held], at[i]]; held = -1; } show(); if (at.every((p, k) => p % 3 === 0 && p < 4 ? k % 3 === 0 && k < 4 : p === k)) { g.classList.add('done'); $('.msg').textContent = 'Красота! Beautiful.'; [...g.children].forEach((x) => { x.disabled = true; }); setTimeout(ok, 1300); } }; }); show(); g.firstChild.focus();
    });
    await password(0, 'Стой! Кто идёт?', 'Halt! Who goes there? Give the first password.', L.first); await puzzle();
    await password(2, 'Third password', 'Nice work. Now the third one.', L.third); const said = await password(3, 'Second password', 'And the one we skipped.', L.second);
    await box('readwrite', (s) => s.put({ key: last, id: L.second.salt }, 'k')); el.remove(); css.remove(); return JSON.parse(said);
  }
  window.OPEN = (async () => {
    let r; for (;;) { try { r = await fetch(new URL('lock.json', base), { cache: 'no-cache' }); if (r.ok || r.status === 404) break; } catch { /* no connection yet */ } await new Promise((ok) => setTimeout(ok, 2000)); }
    if (r.status === 404) return null; const L = await r.json();
    const had = await box('readonly', (s) => s.get('k')); if (had?.id === L.second.salt) { try { return JSON.parse(await open(had.key, L.second)); } catch { /* ask again */ } }
    return unlock(L);
  })();
}
