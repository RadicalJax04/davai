// Where the words on the screen sit and how big they are (drag them, size them, saved in the browser), and whether Dasha is shown.
const $ = (s) => document.querySelector(s); const KEY = 'town.layout';
const PARTS = [
  ['subs', 'Subtitles', '<small>Да́ша</small><div class="ru" lang="ru">Приве́т! Ну что, пойдём?</div><div>Hi! So, are we going?</div>'], ['over', 'Other people talking', '<small>Kostya to Rustam</small><div class="ru" lang="ru">Слы́шишь, баритон?</div><div>You hear that, baritone?</div>'],
  ['name', 'Names of things', '<div class="ru" lang="ru">скаме́йка</div>skaméyka · bench'], ['rhud', 'Money and bag', '<b>1500 ₽</b><br>Bag: хлеб'], ['ammo', 'Bullets', '15 / 15'], ['type', 'Typing box', null], ['znote', 'Zombie score', null], ['zsay', 'Zombie shouting', '<div class="ru" lang="ru">Стоя́ть, су́ка!</div><div>Freeze, bitch!</div>'],
];
let L = {}; try { L = JSON.parse(localStorage[KEY] || '{}'); } catch { L = {}; } const save = () => { localStorage[KEY] = JSON.stringify(L); };
const get = (id) => (L[id] ||= { x: 0, y: 0, s: 1 });
/** moved by a share of the window, so it stays put when the window changes size */
export function apply() { let css = ''; for (const [id] of PARTS) { const p = L[id]; if (p) css += `#${id}{translate:${(p.x * 100).toFixed(2)}vw ${(p.y * 100).toFixed(2)}vh;scale:${p.s}}`; } ($('#layoutCss') || Object.assign(document.head.appendChild(document.createElement('style')), { id: 'layoutCss' })).textContent = css; }
function edit(done) {
  const kept = []; const pane = document.createElement('div'); pane.id = 'layoutPane'; pane.innerHTML = '<div class="bar"><b>Move and size the text</b><span>Drag a box. The + and − buttons, or the mouse wheel over a box, change its size.</span><button id="lreset">Put everything back</button><button id="ldone">Done</button></div>'; document.body.append(pane); const boxes = [];
  for (const [id, title, sample] of PARTS) {
    const e = document.getElementById(id); if (!e) continue; kept.push([e, e.innerHTML, e.hidden, e.placeholder]); if (sample) e.innerHTML = sample; e.hidden = false; const b = document.createElement('div'); b.className = 'lbox'; b.tabIndex = 0; b.setAttribute('role', 'group'); b.setAttribute('aria-label', `${title}: arrow keys move it, plus and minus size it`); b.innerHTML = `<div class="ltag">${title}<button aria-label="${title} smaller">−</button><button aria-label="${title} bigger">+</button></div>`; pane.append(b); boxes.push([b, e]);
    const size = (d) => { const p = get(id); p.s = Math.round(Math.max(0.4, Math.min(3, p.s + d)) * 100) / 100; go(); }; const move = (dx, dy) => { const p = get(id); p.x += dx / innerWidth; p.y += dy / innerHeight; go(); keep(id, e); };
    b.onpointerdown = (ev) => { if (ev.target.closest('button')) return; b.setPointerCapture(ev.pointerId); let [x, y] = [ev.clientX, ev.clientY]; b.onpointermove = (m) => { move(m.clientX - x, m.clientY - y); [x, y] = [m.clientX, m.clientY]; }; b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; }; };
    const [less, more] = b.querySelectorAll('button'); less.onclick = () => size(-0.1); more.onclick = () => size(0.1); b.addEventListener('wheel', (w) => { w.preventDefault(); size(w.deltaY < 0 ? 0.05 : -0.05); }, { passive: false });
    b.onkeydown = (k) => { const n = k.shiftKey ? 40 : 8; const m = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[k.key]; if (m) { k.preventDefault(); move(...m); } else if (k.key === '+' || k.key === '=') size(0.1); else if (k.key === '-') size(-0.1); };
  }
  /** never lets a box leave the window */
  function keep(id, e) { const r = e.getBoundingClientRect(); const p = get(id); const dx = r.right < 60 ? 60 - r.right : r.left > innerWidth - 60 ? innerWidth - 60 - r.left : 0; const dy = r.bottom < 40 ? 40 - r.bottom : r.top > innerHeight - 40 ? innerHeight - 40 - r.top : 0; if (dx || dy) { p.x += dx / innerWidth; p.y += dy / innerHeight; go(); } }
  function go() { apply(); save(); for (const [b, e] of boxes) { const r = e.getBoundingClientRect(); Object.assign(b.style, { left: `${Math.max(4, Math.min(r.left - 6, innerWidth - 162))}px`, top: `${r.top - 6}px`, width: `${Math.max(150, r.width + 12)}px`, height: `${Math.max(44, r.height + 12)}px` }); const t = b.firstChild.style; const low = r.top < 50; t.top = low ? '100%' : 'auto'; t.bottom = low ? 'auto' : '100%'; const far = r.left + 260 > innerWidth; t.right = far ? '0' : 'auto'; t.left = far ? 'auto' : '0'; } }
  $('#lreset').onclick = () => { L = {}; go(); }; const end = () => { for (const [e, h, hid] of kept) { if (e.tagName !== 'INPUT') e.innerHTML = h; e.hidden = hid; } pane.remove(); removeEventListener('resize', go); removeEventListener('keydown', esc, true); done(); }; const esc = (k) => { k.stopPropagation(); if (k.key === 'Escape') end(); }; $('#ldone').onclick = end; addEventListener('keydown', esc, false); addEventListener('resize', go); go(); $('#ldone').focus();
}
/** the menu's part: a button for the layout and a tick for Dasha; B does the same while walking around */
export function layoutMenu({ fairy, said, walking }) {
  apply(); const tick = $('#dvis'); const show = (v) => { localStorage['town.dasha'] = v ? 1 : 0; tick.checked = v; fairy().g.visible = v; }; show(localStorage['town.dasha'] !== '0'); tick.onchange = () => show(tick.checked);
  const say = $('#dnames'); say.checked = localStorage['town.names'] !== '0'; say.onchange = () => { localStorage['town.names'] = say.checked ? 1 : 0; };
  $('#lgo').onclick = () => { $('#rmenu').hidden = true; edit(() => { $('#rmenu').hidden = false; $('#lgo').focus(); }); }; addEventListener('keydown', (e) => { if (e.code !== 'KeyB' || e.repeat || !walking()) return; show(!tick.checked); said(tick.checked ? 'Dasha is back.' : 'Dasha is out of sight. She still hears you: hold Q.', 3); });
}
