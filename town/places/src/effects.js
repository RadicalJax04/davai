// Body state from outside the shop: energy (food / coffee; drains over the day, a hungry Gene gets a reminder) and
// drink (alcohol: the view sways - which moves your aim too - and blurs a bit; coffee/water/time
// sober you up). G.places.drunk() is exposed for the vehicles module (drunk driving) and combat.
export function makeEffects(G, P) {
  const S = P.sec.body ||= { energy: 70, drunk: 0, lastT: null, hungryWarned: false };
  const E = { sway: { yaw: 0, pitch: 0 } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  E.energy = () => S.energy; E.drunk = () => S.drunk;
  E.consume = (m) => {
    if (m.energy) S.energy = clamp(S.energy + m.energy, 0, 100);
    if (m.heal) G.player.heal(m.heal);
    if (m.alcohol) S.drunk = clamp(S.drunk + 0.17 * m.alcohol, 0, 1);
    if (m.sober) S.drunk = clamp(S.drunk - m.sober, 0, 1);
    S.hungryWarned = false;
    const verb = /drink|cup|can|beer|glass|shot|bottle|mug/.test(m.kind) ? 'drank' : 'ate';
    G.hud.toast(`You ${verb} the ${m.name.split(',')[0].toLowerCase()}.${m.energy ? ` Energy ${Math.round(S.energy)}%.` : ''}${m.alcohol ? (S.drunk > 0.6 ? ' You feel it now.' : S.drunk > 0.3 ? ' Warm and loose.' : '') : ''}`, 'good', 3);
    G.bus.emit('places:consumed', { item: m.id, energy: S.energy, drunk: S.drunk }); hud(); G.save.dirty = true;
  };
  function hud() { G.hud.setStatus('places-body', `Energy ${Math.round(S.energy)}%${S.drunk > 0.08 ? `  -  ${S.drunk > 0.6 ? 'drunk' : S.drunk > 0.3 ? 'buzzed' : 'had a drink'}` : ''}`); }
  // game-time drain: ~100% over 16 waking hours; alcohol burns off ~0.12/h
  G.bus.on('clock:minute', ({ t }) => {
    const dt = S.lastT == null ? 1 : Math.min(240, Math.max(0, t - S.lastT)); S.lastT = t;
    S.energy = clamp(S.energy - dt * 100 / (16 * 60), 0, 100); S.drunk = clamp(S.drunk - dt * 0.12 / 60, 0, 1);
    if (S.energy < 20 && !S.hungryWarned) { S.hungryWarned = true; G.hud.toast('You\'re getting hungry. The Lakeview Diner is up the road (phone: P, Map).', 'warn', 6); }
    if (t % 5 === 0) hud();
  });
  G.bus.on('clock:set', ({ t }) => { S.lastT = t; });
  // sway: a smooth wander added to the view (so it moves the aim) + a light blur when drunk
  let tt = 0; let last = { y: 0, p: 0 }; let blurOn = 0;
  E.update = (dt) => {
    tt += dt; const k = S.drunk; const pl = G.player;
    const y = k * (Math.sin(tt * 0.7) * 0.035 + Math.sin(tt * 1.9 + 1.3) * 0.012); const p = k * (Math.sin(tt * 0.9 + 0.4) * 0.02 + Math.sin(tt * 2.3) * 0.007);
    if (pl.locked && !pl.frozen) { pl.yaw += y - last.y; pl.pitch += p - last.p; } last = { y, p }; E.sway = { yaw: y, pitch: p };
    const b = k > 0.3 ? ((k - 0.3) * 2.2).toFixed(2) : 0; if (b !== blurOn) { blurOn = b; G.renderer.domElement.style.filter = b ? `blur(${b}px)` : ''; }
  };
  E.aimJitter = () => 0.012 + S.drunk * 0.06; // metres at 2.4 m (darts / pool)
  hud();
  return E;
}
