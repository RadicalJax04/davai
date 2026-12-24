// The yard, the house and the store: plain data plus walking rules, no graphics, so it can be tested without a browser.
export const solids = []; export const things = []; export const signs = [];
const box = (x, y, z, w, h, d, c, o = {}) => { const b = { x, y, z, w, h, d, c, solid: true, ...o }; solids.push(b); return b; };
const deco = (x, y, z, w, h, d, c, o = {}) => box(x, y, z, w, h, d, c, { solid: false, ...o });
// A room with one doorway. side = which wall the door is in; windows are cut as glowing panels.
function room(cx, cz, w, d, h, side, wall, floor, roof) {
  const T = 0.2; const D = 1.3; const H = 2.15;
  const wallX = (z, door) => { if (!door) return box(cx, h / 2, z, w, h, T, wall); const p = (w - D) / 2; box(cx - (D + p) / 2, h / 2, z, p, h, T, wall); box(cx + (D + p) / 2, h / 2, z, p, h, T, wall); box(cx, (h + H) / 2, z, D, h - H, T, wall); };
  const wallZ = (x, door) => { if (!door) return box(x, h / 2, cz, T, h, d, wall); const p = (d - D) / 2; box(x, h / 2, cz - (D + p) / 2, T, h, p, wall); box(x, h / 2, cz + (D + p) / 2, T, h, p, wall); box(x, (h + H) / 2, cz, T, h - H, D, wall); };
  wallX(cz - d / 2, side === 'n'); wallX(cz + d / 2, side === 's'); wallZ(cx - w / 2, side === 'w'); wallZ(cx + w / 2, side === 'e');
  deco(cx, 0.03, cz, w, 0.06, d, floor); deco(cx, h + 0.1, cz, w + 0.6, 0.2, d + 0.6, roof);
}
// ---- the store: ПРОДУКТЫ
room(0, -13, 11, 9, 3.2, 's', '#8fae9c', '#a79c8a', '#59616e');
signs.push({ x: 0, y: 2.72, z: -8.36, w: 5, h: 0.7, text: 'ПРОДУКТЫ', bg: '#a8121f', fg: '#fff' });
box(0, 0.55, -15, 6, 1.1, 0.7, '#7b4a28'); deco(0, 1.13, -15, 6.2, 0.06, 0.9, '#c08a55');
export const shelves = [[-3.4, 1.05], [-1.1, 1.05], [1.1, 1.05], [3.4, 1.05], [-3.4, 1.85], [-1.1, 1.85], [1.1, 1.85], [3.4, 1.85]];
for (const y of [0.9, 1.7, 2.5]) box(0, y, -17.1, 9.4, 0.05, 0.45, '#6b4226');
box(-4.8, 0.95, -11, 0.8, 1.9, 1.8, '#dfe6ee'); deco(2.6, 1.32, -15, 0.45, 0.35, 0.4, '#20242c');
// ---- the house
room(-17, 5, 9, 8, 2.8, 'e', '#c9b78e', '#8a5a35', '#7d2a23');
deco(-17, 1.55, 1.13, 3.4, 1.7, 0.05, '#8f1420', { carpet: true });
box(-17, 0.3, 1.75, 2.2, 0.6, 1.2, '#3b4f86'); deco(-17.8, 0.68, 1.75, 0.5, 0.16, 0.9, '#f2f2f2');
box(-20.6, 0.4, 6, 1.2, 0.8, 1.6, '#8a5a35'); deco(-20.6, 1.02, 6, 0.32, 0.44, 0.32, '#e3ae3c', { samovar: true });
box(-15.4, 0.5, 8.5, 1.8, 1, 0.6, '#4a2f1c'); deco(-15.4, 1.35, 8.5, 1.1, 0.7, 0.4, '#1b1e24');
// ---- the yard: blocks, bench, garages, fence
for (const [x, z, w, h, d] of [[-34, -26, 14, 27, 10], [-12, -34, 16, 27, 9], [12, -34, 16, 24, 9], [34, -24, 12, 30, 12], [34, 14, 11, 27, 22], [-38, 8, 9, 24, 24]]) box(x, h / 2, z, w, h, d, '#8d95a3', { block: true });
box(8, 0.42, 2, 2.4, 0.1, 0.6, '#7b4a28'); box(8, 0.2, 2, 2, 0.4, 0.3, '#3d4048');
for (let i = 0; i < 4; i++) box(14 + i * 3.4, 1.2, 15, 3.1, 2.4, 5, ['#54705f', '#7a4a3a', '#5b6578', '#80704a'][i]);
box(0, 1, 27, 78, 2, 0.3, '#6b7280'); box(39, 1, 0, 0.3, 2, 56, '#6b7280'); box(-39, 1, 0, 0.3, 2, 56, '#6b7280'); box(0, 1, -28.5, 78, 2, 0.3, '#6b7280');
box(-2, 0.45, 18, 5, 0.9, 0.4, '#7b4a28'); // the plank the bottles stand on
export const bottles = [-4, -3.2, -2.4, -1.6, -0.8, 0].map((x) => ({ x, y: 1.06, z: 18 }));
// ---- the coffee shop
room(19, -12, 10, 8, 3.2, 's', '#c98f5a', '#6b4a35', '#4b3428');
signs.push({ x: 19, y: 2.72, z: -7.86, w: 3.4, h: 0.7, text: 'КОФЕ', bg: '#2b1c14', fg: '#ffd9a0' });
box(19, 0.55, -13.6, 6, 1.1, 0.7, '#4b3428'); deco(19, 1.13, -13.6, 6.2, 0.06, 0.9, '#d9a066'); deco(17.2, 1.45, -13.6, 0.8, 0.6, 0.5, '#b9c0c9');
for (const [x, z] of [[15.8, -9.8], [22.3, -9.8], [22.3, -12.2]]) { box(x, 0.4, z, 0.8, 0.8, 0.8, '#7b4a28'); }
// ---- the shawarma stand
box(-12, 1.4, -13.5, 4, 2.8, 0.2, '#d8d2c4'); box(-14, 1.4, -12, 0.2, 2.8, 3, '#d8d2c4'); box(-10, 1.4, -12, 0.2, 2.8, 3, '#d8d2c4'); box(-12, 0.55, -10.5, 4, 1.1, 0.5, '#a8121f'); deco(-12, 2.9, -12, 4.6, 0.2, 3.8, '#a8121f');
signs.push({ x: -12, y: 2.5, z: -10.15, w: 3.8, h: 0.55, text: 'ШАУРМА', bg: '#ffd23f', fg: '#7d0a15' }); deco(-13, 1.7, -12.6, 0.35, 0.9, 0.35, '#8a4b24');
// ---- Nina's bench, the chess table, the bus stop, Tolya's Lada
box(-9, 0.42, 11, 2.4, 0.1, 0.6, '#54705f'); box(-9, 0.2, 11, 2, 0.4, 0.3, '#3d4048');
box(3, 0.38, 8.5, 0.9, 0.76, 0.9, '#7b4a28'); deco(3, 0.78, 8.5, 0.6, 0.03, 0.6, '#e9e2d0'); box(3, 0.22, 9.6, 0.5, 0.44, 0.5, '#5b6578'); box(3, 0.22, 7.4, 0.5, 0.44, 0.5, '#5b6578');
box(-26, 1.25, 24.6, 4.4, 2.5, 0.15, '#6f8fae'); deco(-26, 2.55, 23.9, 4.6, 0.12, 1.6, '#3d4048'); box(-26, 0.42, 24.1, 2.6, 0.1, 0.45, '#7b4a28'); signs.push({ x: -26, y: 2.85, z: 23.2, w: 2.6, h: 0.42, text: 'ОСТАНОВКА', bg: '#ffd23f', fg: '#1b1b1b' });
box(20, 0.62, 10, 4, 0.75, 1.65, '#3f6f8f'); deco(20.1, 1.25, 10, 2, 0.55, 1.45, '#bcd3df'); for (const x of [18.7, 21.3]) for (const z of [9.25, 10.75]) deco(x, 0.3, z, 0.6, 0.6, 0.2, '#17191d');
// Where people spend time. seat = you sit exactly there; via = the open ground next to it.
const F = Math.PI;
export const spots = { bench: { x: 8, z: 2.05, face: 0, seat: true, via: { x: 8, z: 3 } }, bench2: { x: 8.75, z: 2.05, face: 0, seat: true, via: { x: 8.75, z: 3 } }, nina: { x: -9, z: 11.05, face: 0, seat: true, via: { x: -9, z: 12 } }, nina2: { x: -8.2, z: 11.05, face: 0, seat: true, via: { x: -8, z: 12 } }, chess: { x: 3, z: 9.6, face: F, seat: true, via: { x: 3, z: 10.5 } }, chess2: { x: 3, z: 7.4, face: 0, seat: true, via: { x: 3, z: 6.5 } }, garages: { x: 20, z: 8.5, face: 0 }, garages2: { x: 18, z: 8.2, face: 0.6 }, cafe: { x: 18.3, z: -12.6, face: F }, cafe2: { x: 21.2, z: -10, face: F / 2 }, cafe3: { x: 17, z: -10, face: -F / 2 }, kiosk: { x: -12.5, z: -9.4, face: F }, kiosk2: { x: -11, z: -9, face: F + 0.4 }, shop: { x: 1, z: -13.8, face: F }, shop2: { x: -3, z: -10.5, face: F }, music: { x: 10, z: -6.2, face: 0.3 }, music2: { x: 11, z: -4, face: F }, stop: { x: -26, z: 22.8, face: F }, stop2: { x: -24.8, z: 22.8, face: F }, home: { x: -11, z: 5, face: -F / 2 }, yard: { x: -2, z: 1, face: 0 }, yard2: { x: 4, z: -3, face: 1 } };
const person = (id, name, home, look, o = {}) => ({ id, name, x: spots[home].x, z: spots[home].z, face: spots[home].face || 0, home, look, speed: 1.25, walks: [home], ...o });
export const people = [
  { id: 'galya', name: 'Тётя Га́ля', x: 0, z: -16, face: 0, fixed: true, look: { coat: '#2c6a72', scarf: '#b3202e', apron: '#f1ece0' } },
  person('bear', 'Ми́ша', 'bench', { bear: true }, { walks: ['bench', 'bench', 'chess2', 'kiosk2', 'garages2', 'cafe3'], speed: 1.05 }),
  { id: 'dasha', name: 'Да́ша', x: -14.2, z: 6.2, face: 0, fairy: true },
  { id: 'lyosha', name: 'Лёша', x: 19, z: -14.6, face: 0, fixed: true, look: { coat: '#2b2f38', hair: '#8a5a2b', apron: '#5a3a28' } },
  { id: 'rustam', name: 'Руста́м', x: -12, z: -11.6, face: 0, fixed: true, look: { coat: '#f0ede6', hair: '#17130f', beard: '#17130f', apron: '#a8121f' } },
  person('nina', 'Ба́ба Ни́на', 'nina', { coat: '#6d4a7a', scarf: '#d8c06a', size: 0.86 }, { walks: ['nina', 'nina', 'shop', 'yard', 'bench2'], speed: 0.75 }),
  person('tolya', 'Дя́дя То́ля', 'garages', { coat: '#3f4f3a', hat: '#22252b', beard: '#8b8b8b' }, { walks: ['garages', 'garages', 'kiosk', 'garages2', 'bench2'] }),
  person('vika', 'Ви́ка', 'kiosk2', { coat: '#f0b400', hair: '#c1440e', bag: '#f0b400' }, { walks: ['kiosk2', 'cafe', 'shop2', 'home', 'garages2', 'stop', 'yard2'], speed: 2 }),
  person('arkady', 'Арка́дий Льво́вич', 'chess', { coat: '#4a3b2e', hair: '#e4e4e4', beard: '#e4e4e4', glasses: true }, { walks: ['chess', 'chess', 'cafe2', 'nina2', 'yard'], speed: 0.95 }),
  person('igor', 'И́горь', 'yard', { coat: '#1f2c4a', hat: '#1f2c4a', badge: '#e0b457' }, { walks: ['yard', 'kiosk', 'stop2', 'garages2', 'music2', 'bench2', 'yard2'], speed: 1.15 }),
  person('kostya', 'Ко́стя', 'music', { coat: '#5b2434', hair: '#3a2417', guitar: true }, { walks: ['music', 'music', 'cafe3', 'stop', 'music2'] })];
export const gunSpot = { x: -17, y: 1.6, z: 1.25 };
export const start = { x: -15.5, z: 5, yaw: -Math.PI / 2 };
// Things that have names: look at them to see the Russian.
export const inside = (x, z) => (Math.abs(x) < 5.5 && z < -8.5 && z > -17.5 ? 'shop' : Math.abs(x - 19) < 5 && z < -8 && z > -16 ? 'cafe' : Math.abs(x + 17) < 4.5 && Math.abs(z - 5) < 4 ? 'home' : null);
things.push({ ru: 'кофе́йня', tr: 'kaféynya', en: 'coffee shop', x: 19, y: 2.7, z: -7.9, r: 1.6 }, { ru: 'остано́вка', tr: 'astanófka', en: 'bus stop', x: -26, y: 2.6, z: 23.4, r: 1.3 }, { ru: 'ша́хматы', tr: 'shákhmaty', en: 'chess', x: 3, y: 0.8, z: 8.5, r: 0.4 }, { ru: 'маши́на', tr: 'mashýna', en: 'car', x: 20.6, y: 0.9, z: 10, r: 1.1 });
things.push({ ru: 'ковёр', tr: 'kavyór', en: 'carpet', x: -17.9, y: 1.9, z: 1.2, r: 0.5 }, { ru: 'крова́ть', tr: 'kravát\u2019', en: 'bed', x: -17, y: 0.6, z: 1.75, r: 0.7 }, { ru: 'самова́р', tr: 'samavár', en: 'samovar', x: -20.6, y: 1.05, z: 6, r: 0.35 }, { ru: 'стол', tr: 'stol', en: 'table', x: -20.6, y: 0.6, z: 6, r: 0.6 }, { ru: 'телеви́зор', tr: 'tilivízar', en: 'TV', x: -15.4, y: 1.35, z: 8.4, r: 0.5 }, { ru: 'холоди́льник', tr: 'khaladíl\u2019nik', en: 'fridge', x: -4.8, y: 1.1, z: -11, r: 0.8 }, { ru: 'ка́сса', tr: 'kássa', en: 'checkout', x: 2.6, y: 1.35, z: -15, r: 0.35 }, { ru: 'скаме́йка', tr: 'skaméyka', en: 'bench', x: 8.9, y: 0.45, z: 2, r: 0.4 }, { ru: 'гара́ж', tr: 'garásh', en: 'garage', x: 17.4, y: 1.2, z: 12.4, r: 1.2 }, { ru: 'магази́н', tr: 'magazín', en: 'store', x: 0, y: 2.7, z: -8.3, r: 1.8 });

export const R = 0.32;
export const blocked = (x, z, r = R) => solids.some((b) => b.solid && b.y - b.h / 2 < 1.7 && b.y + b.h / 2 > 0.3 && Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
const body = (x, z, from) => people.some((p) => { const d = Math.hypot(x - p.x, z - p.z); return !p.fairy && d < R + 0.34 && (!from || d < Math.hypot(from.x - p.x, from.z - p.z)); }); // someone who walked into you never pins you: you can always step away
export const free = (x, z, from) => !blocked(x, z) && !body(x, z, from);
export function move(p, dx, dz) { const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08)); for (let i = 0; i < n; i++) { if (free(p.x + dx / n, p.z, p)) p.x += dx / n; if (free(p.x, p.z + dz / n, p)) p.z += dz / n; } }
/** the shop's side of a reply: returns the new state and what went wrong, if anything */
export function shop(st, r, items) {
  const price = (id) => items.find((i) => i.id === id)?.price || 0; const order = [...st.order, ...r.add];
  for (const id of r.remove) { const k = order.indexOf(id); if (k >= 0) order.splice(k, 1); }
  const total = order.reduce((n, id) => n + price(id), 0);
  if (!r.paid || !order.length) return { ...st, order, total };
  if (total > st.money) return { ...st, order, total, short: true };
  return { ...st, money: st.money - total, bag: [...st.bag, ...order], order: [], total: 0, bought: order };
}
