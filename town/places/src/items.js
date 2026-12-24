// Things you can buy that go into the inventory, with real use handlers where cheap: snacks / drinks (eat or drink from
// the hotbar), scratch-off tickets, LED flashlight (a real spotlight on the camera), tape measure (measures what you
// look at), first-aid kit (combat's own kit when combat is loaded), crowbar (melee like fists, pries a closed door =
// break-in), Glock magazine and 9 mm ammo (go into combat's reserve), duct tape, gloves, ice melt, washer fluid, scraper.
import * as THREE from 'three';

export function makeItems(G, P) {
  const I = { light: null, lightOn: false };
  const def = (id, name, icon, use, verb, o = {}) => G.items.define({ id: 'pl_' + id, name, icon, model: 'placeholder', stack: o.stack ?? 1, use: 'places.' + use, verb, tags: ['places', ...(o.tags || [])], hold: o.hold });
  const food = (id, name, icon) => def(id, name, icon, 'eat', 'Eat / drink', { stack: 6, tags: ['food'] });
  // snacks + drinks from the store (menu ids)
  const store = P.data.places.pantry_plus.menu;
  for (const m of store) if (!['lottery', 'item', 'prepay'].includes(m.kind)) food(m.id, m.name, { cup: '☕', can: '\u{1F964}', hotdog: '\u{1F32D}', bag: '\u{1F35F}', bar: '\u{1F36B}', bottle: '\u{1F4A7}' }[m.kind] || '\u{1F36A}');
  def('scratch2', 'Hoosier Gold scratch-off', '\u{1F3AB}', 'scratch', 'Scratch', { stack: 10 }); def('scratch5', 'Lucky 7s scratch-off', '\u{1F3AB}', 'scratch', 'Scratch', { stack: 10 });
  def('flashlight', 'LED flashlight', '\u{1F526}', 'flashlight', 'Light on/off');
  def('tapemeasure', '25 ft tape measure', '\u{1F4CF}', 'tape', 'Measure');
  if (!G.items.get('firstaid')) def('firstaid', 'First-aid kit', '✚', 'firstaid', 'Patch up', { stack: 3 });
  def('crowbar', '24 in crowbar', '\u{1F527}', 'crowbar', 'Swing / pry', { tags: ['weapon', 'blunt'] });
  def('glockmag', 'Glock 19 magazine (15)', '\u{1F4E6}', 'mag', 'Load into the reserve', { stack: 4 });
  def('ammo9', '9 mm ammo (50)', '\u{1F4E6}', 'ammo', 'Load into the reserve', { stack: 4 });
  def('ducttape', 'Duct tape', '\u{1F9FB}', 'flavor', 'Use'); def('workgloves', 'Insulated work gloves', '\u{1F9E4}', 'gloves', 'Put on / take off');
  def('icemelt', 'Ice melt, 20 lb', '\u{1F9C2}', 'icemelt', 'Spread'); def('washerfluid', 'Washer fluid', '\u{1F9F4}', 'washer', 'Top up the pickup'); def('icescraper', 'Ice scraper', '\u{1F9CA}', 'scraper', 'Scrape the windshield');
  I.idFor = (m) => { const id = m.item || m.id; if (id === 'firstaid' && G.items.get('firstaid')) return 'firstaid'; return 'pl_' + id; };

  const held = () => G.inventory.held(); const take = (id) => G.inventory.remove(id, 1);
  const H = (name, fn) => G.items.handler('places.' + name, (ctx) => { try { fn(ctx, held()?.def); } catch (e) { console.error('[places] item', name, e); } });
  H('eat', (ctx, d) => { const id = d.id.slice(3); const m = store.find((x) => x.id === id); if (!m) return; take(d.id); P.effects.consume(m); });
  H('scratch', (ctx, d) => { take(d.id); P.games.scratch(d.id === 'pl_scratch5' ? 5 : 2); });
  H('flashlight', () => {
    if (!I.light) { const l = new THREE.SpotLight(0xfff4e6, 0, 26, 0.36, 0.45, 1.6); l.position.set(0.15, -0.15, 0); l.target.position.set(0.1, -0.3, -5); G.camera.add(l); G.camera.add(l.target); I.light = l; }
    I.lightOn = !I.lightOn; I.light.intensity = I.lightOn ? 22 : 0; G.hud.toast(I.lightOn ? 'Flashlight on.' : 'Flashlight off.', 'info', 1.5); G.bus.emit('places:flashlight', { on: I.lightOn });
  });
  H('tape', () => { const { o, d } = G.player.aim(); const w = G.world.raycast(o, d, 12, { people: true }); if (!w) { G.hud.toast('The tape only goes 25 feet.', 'info', 2); return; }
    const m = w.distance; const inch = m / 0.0254; G.hud.toast(`${Math.floor(inch / 12)} ft ${Math.round(inch % 12)} in  (${m.toFixed(2)} m)${w.what === 'npc' ? ' to ' + (G.npcs.get(w.npcId)?.name || 'them') : ''}`, 'info', 4); });
  H('firstaid', () => { if (G.player.health >= G.player.maxHealth) { G.hud.toast('Nothing to patch up.', 'info', 2); return; } take('pl_firstaid'); G.player.heal(40); G.hud.toast('Bandaged up (+40).', 'good', 3); });
  H('crowbar', (ctx) => {
    const p = P.places.list.find((x) => x.doorBlock && !x.doorBlock.forced && Math.hypot(G.player.position.x - x.fr.toWorld(x.fr.doorX, -0.5).x, G.player.position.z - x.fr.toWorld(x.fr.doorX, -0.5).z) < 2.2);
    if (p) { P.crime.breakIn(p); return; }
    if (G.player.mode === 'human') G.items.run('fists', { ...ctx, item: { id: 'pl_crowbar', name: 'Crowbar' } }); else G.hud.toast('Switch to HUMAN mode (H) to swing it.', 'info', 2);
  });
  const vm = () => G.modules.combat?.api?.combat?.vm || null;
  H('mag', () => { const v = vm(); if (!v) { G.hud.toast('Nothing to load it into.', 'info', 2); return; } take('pl_glockmag'); v.reserve += 15; G.hud.toast(`Spare magazine: reserve now ${v.reserve} rounds.`, 'good', 3); });
  H('ammo', () => { const v = vm(); if (!v) { G.hud.toast('Nothing to load it into.', 'info', 2); return; } take('pl_ammo9'); v.reserve += 50; G.hud.toast(`Loaded 50 rounds: reserve now ${v.reserve}.`, 'good', 3); });
  H('flavor', () => G.hud.toast('You tear off a strip of duct tape. Fixes everything.', 'info', 3));
  H('gloves', () => { P.sec.gloves = !P.sec.gloves; G.hud.toast(P.sec.gloves ? 'Gloves on. Hands warm.' : 'Gloves off.', 'info', 2); G.bus.emit('places:gloves', { on: P.sec.gloves }); });
  H('icemelt', () => { const z = G.world.zoneAt(G.player.position.x, G.player.position.z); if (z !== 'outside') { G.hud.toast('Ice melt goes outside.', 'info', 2); return; } take('pl_icemelt'); G.hud.toast('You spread ice melt around. The steps won\'t be slick for a while.', 'good', 3); G.bus.emit('places:icemelt', { x: G.player.position.x, z: G.player.position.z }); });
  const nearPickup = () => { const c = G.modules.vehicles?.S?.byOwner?.get('P01'); const cp = c?.pos || c?.root?.position; return cp && Math.hypot(cp.x - G.player.position.x, cp.z - G.player.position.z) < 3.5; };
  H('washer', () => { if (!nearPickup()) { G.hud.toast('Stand by your pickup.', 'info', 2); return; } take('pl_washerfluid'); G.hud.toast('Washer fluid topped up.', 'good', 2); });
  H('scraper', () => { if (!nearPickup()) { G.hud.toast('Stand by your pickup.', 'info', 2); return; } G.hud.toast('You scrape the frost off the windshield.', 'info', 3); G.bus.emit('places:scraped', {}); });
  return I;
}
