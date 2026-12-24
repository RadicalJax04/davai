// Staff (waitress, cook, cashier, bartender, regulars, clerk, teller) + police + robber bodies (web/models/staff/S01..S11,
// MakeHuman, same rig/anims as the co-workers), a tiny walker for moving people inside an interior (the core nav grid
// does not reach the interiors), seating, and talking: a staff member answers through the server slot (one Sonnet
// mind per staff member, spawned only when addressed, like the co-workers). Lines typed with Enter/T or said with V
// that no co-worker takes (npcmind:playerSaid with to=[]) go to the staff member you look at / name / stand next to;
// E on a staff member opens a small "say" box addressed to them.
const STAFF_URL = (id) => new URL(`../models/staff/${id}.glb`, import.meta.url).href;
const WALK = 1.35;

export function makeStaff(G, P) {
  const THREE = G.THREE; const list = new Map(); // id -> { id, def, npc, place, home, busy, walking }
  let meta = {}; const metaP = fetch(new URL('../models/staff/people.json', import.meta.url)).then((r) => r.json()).then((m) => (meta = m)).catch(() => ({}));
  const S = {
    list, meta: () => meta,
    get: (id) => list.get(id) || null,
    async spawn(id, at, o = {}) {
      if (list.has(id)) return list.get(id); await metaP; const def = P.data.staff[id] || { name: id, role: 'person' };
      const n = await G.npcs.spawn({ id: o.npcId || id, name: def.name, model: STAFF_URL(id), at: { x: at.x, z: at.z, yaw: at.yaw ?? 0 }, height: meta[id]?.height_m || 1.72, title: o.title || cap(def.role) + (def.place ? ' - ' + (P.data.places[def.place]?.name || '') : '') });
      n.person = { id: n.id, name: def.name, title: n.title, staff: true, role: def.role };
      n.visible = n.root.visible = !!o.visible; n.managed = false; n.blob = blob(n);
      const s = { id: n.id, bodyId: id, def, npc: n, place: o.place || def.place || null, home: o.home || null, walking: null };
      list.set(n.id, s);
      if (!o.noInteract) s.handle = G.interact.register({ id: n.id, kind: 'person', name: def.name, npc: n, reach: 3.2, prompts: { use: o.use ?? 'Order', inspect: 'Look at', talk: 'Talk' },
        onUse: (ctx) => P.onStaffUse?.(s, ctx), onTalk: () => S.openSay(s), onInspect: () => G.hud.toast(`${def.name} - ${n.title}`, 'info', 3), enabled: () => n.visible });
      return s;
    },
    remove(id) { const s = list.get(id); if (!s) return; s.handle?.remove(); s.npc.blob?.removeFromParent(); G.npcs.remove(id); list.delete(id); },
    show(s, on) { s.npc.visible = s.npc.root.visible = on; if (s.npc.blob) s.npc.blob.visible = on; },
    // put someone at a spot, standing or sitting (seat: { x, z, yaw, h, table })
    placeAt(n, at, anim = 'idle') {
      n.stop?.(); let x = at.x, z = at.z;
      if (anim === 'sit') { const f = 0.1; x += -Math.sin(at.yaw) * -f; z += -Math.cos(at.yaw) * -f; } // root sits 0.10 m in front of the hips
      n.position.set(x, G.world.groundAt(x, z), z); n.setHeading(at.yaw + Math.PI); n.turnTo = null; n.playAnim(anim, { fade: 0 });
      n.state = anim === 'sit' ? 'sitting' : anim === 'work' ? 'working' : 'idle';
    },
    // walk along room points (already in world coords); resolves on arrival
    walk(n, pts, o = {}) {
      return new Promise((res) => { const w = { pts: pts.slice(), res, speed: o.speed || WALK, anim: o.anim || 'idle', yaw: o.yaw }; const s = [...list.values()].find((x) => x.npc === n); if (s) { if (s.walking) s.walking.res(false); s.walking = w; } else (S._extra ||= new Map()).set(n, w); n.playAnim('walk'); });
    },
    update(dt) {
      const step = (n, w, done) => {
        const t = w.pts[0]; if (!t) { done(); n.playAnim(w.anim); if (w.yaw != null) n.face(w.yaw); w.res(true); return; }
        const dx = t.x - n.position.x, dz = t.z - n.position.z, d = Math.hypot(dx, dz); const k = w.speed * dt;
        if (d <= k) { n.position.x = t.x; n.position.z = t.z; w.pts.shift(); } else { n.position.x += dx / d * k; n.position.z += dz / d * k; n.turnTo = Math.atan2(dx, dz); }
        if (n.actions?.walk && n.cur === n.actions.walk) n.cur.timeScale = w.speed / WALK;
      };
      for (const s of list.values()) { if (s.walking && !s.npc.controller?.startsWith?.('combat')) step(s.npc, s.walking, () => (s.walking = null)); const b = s.npc.blob; if (b && b.visible) b.position.set(s.npc.position.x, s.npc.position.y + 0.012, s.npc.position.z); }
      if (S._extra) for (const [n, w] of S._extra) step(n, w, () => S._extra.delete(n));
    },
    // ---------------- talking ----------------
    pinned: null,
    openSay(s) {
      if (!s.npc.visible) return; S.pinned = s.id; s.npc.face({ x: G.player.position.x, z: G.player.position.z });
      let box = document.getElementById('plSay');
      if (!box) { box = document.createElement('div'); box.id = 'plSay'; box.className = 'pc-in pl-say'; box.innerHTML = '<div class="to"></div><input type="text" maxlength="300" placeholder="Say something... (Enter = say, Esc = cancel)">'; document.body.appendChild(box);
        const inp = box.querySelector('input');
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); const t = inp.value.trim(); close(true); if (t) S.say(S.pinned, t, true); } if (e.key === 'Escape') { e.preventDefault(); close(true); } });
        inp.addEventListener('keyup', (e) => e.stopPropagation()); }
      const close = (relock) => { box.classList.remove('on'); box.style.display = 'none'; G.player.freeze('places-say', false); if (relock && G.started) { try { G.renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch { /* needs a click */ } } };
      box.querySelector('.to').textContent = 'to ' + s.def.first; box.style.display = 'block'; box.classList.add('on'); const inp = box.querySelector('input'); inp.value = '';
      G.ui._noPause = true; if (document.pointerLockElement) document.exitPointerLock(); G.player.freeze('places-say', true); setTimeout(() => inp.focus(), 0);
    },
    // who in this place does an unaddressed line go to?
    addressee(text, place) {
      const here = [...list.values()].filter((s) => s.npc.visible && s.npc.alive && s.place === place?.id && s.def.role !== 'robber' && dist(s.npc) < 12);
      const named = here.find((s) => new RegExp(`\\b(${s.def.first}|${s.def.name.split(' ').pop()}|${s.def.role})\\b`, 'i').test(text)); if (named) return named;
      if (S.pinned && list.get(S.pinned)?.npc.visible && dist(list.get(S.pinned).npc) < 6) return list.get(S.pinned);
      const t = G.interact.target?.(); if (t?.kind === 'person' && list.has(t.id)) return list.get(t.id);
      const near = here.filter((s) => dist(s.npc) < 4).sort((a, b) => dist(a.npc) - dist(b.npc))[0]; return near || null;
    },
    busy: new Set(),
    async say(id, text, echo = false) {
      const s = list.get(id); if (!s || !s.npc.alive) return; if (echo) P.subtitle?.(text);
      if (S.busy.has(id)) { G.hud.toast(`${s.def.first} is still answering...`, 'info', 2); return; }
      S.busy.add(id); s.npc.face({ x: G.player.position.x, z: G.player.position.z }); const was = s.npc.animName; s.npc.playAnim('talk'); G.hud.bubble(s.npc, '...', 30);
      let r = null; try { r = await G.api('/api/places/say', { saveId: P.saveId(), staffId: s.bodyId, npcId: id, text, situation: P.situation(s) }); } catch (e) { r = { lines: [{ say: fallbackLine(s, text) }], actions: [], error: e.message }; }
      S.busy.delete(id); G.hud.bubble(s.npc, '', 0.01);
      const lines = (r?.lines || []).map((l) => String(l.say || '').trim()).filter(Boolean);
      let delay = 0; for (const line of lines.slice(0, 3)) { setTimeout(() => { if (s.npc.alive) s.npc.say(line); }, delay); delay += Math.min(6000, 1400 + line.length * 45); }
      setTimeout(() => { if (s.npc.alive && !s.walking && s.npc.state !== 'sitting') s.npc.playAnim(was === 'walk' ? 'idle' : was || 'idle'); }, delay + 300);
      for (const a of r?.actions || []) { try { P.onStaffAction?.(s, a); } catch (e) { console.warn('[places] action', e); } }
      G.bus.emit('places:staffSaid', { id, lines, actions: r?.actions || [] });
    },
  };
  const dist = (n) => Math.hypot(n.position.x - G.player.position.x, n.position.z - G.player.position.z);
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
  function blob(n) { // soft contact shadow (the interiors' baked floors don't receive real-time shadows)
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.visible = false; G.scene.add(m); return m;
  }
  function fallbackLine(s, text) {
    const r = s.def.role; if (/coffee/i.test(text) && r === 'waitress') return 'Coffee, comin\' right up, hon.';
    return { waitress: 'What can I get ya, hon?', cook: 'Order up in a minute.', cashier: 'That all for you?', bartender: 'What are we drinking?', regular: 'Cold one out there, ain\'t it.', clerk: 'Holler if you need help finding anything.', teller: 'How can I help you today?' }[r] || 'Hm?';
  }
  // E-less talk: lines nobody else took
  G.bus.on('npcmind:playerSaid', ({ text, to }) => { if (to?.length) return; const pl = P.current(); if (!pl) return; const s = S.addressee(text, pl); if (s) S.say(s.id, text); });
  // keep the proxchat box honest inside a place: "nobody close enough" -> who will actually answer
  document.addEventListener('input', (e) => { if (!e.target?.closest?.('.pc-in') || e.target.closest('#plSay')) return; const pl = P.current(); if (!pl) return; const box = e.target.closest('.pc-in'); const toEl = box.querySelector('.to'); const v = e.target.value;
    setTimeout(() => { if (toEl && /nobody/i.test(toEl.textContent)) { const s = S.addressee(v, pl); if (s) toEl.textContent = 'to ' + s.def.first; } }, 0); }, true);
  return S;
}
